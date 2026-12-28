import json
import logging
from datetime import timedelta
from urllib.parse import urlparse

import requests
from django.conf import settings
from django.contrib.auth import get_user_model
from django.utils import timezone
from pywebpush import WebPushException, webpush

from accounts.services import FavoritesService
from schedule.models import Session

from .models import PushDelivery, PushSubscription

logger = logging.getLogger(__name__)

LEADS = (60, 30, 15)
PRACTICE = {Session.Type.FP1, Session.Type.FP2, Session.Type.FP3, Session.Type.OTHER}
GONE = {404, 410}
PUSH_HOSTS = ("fcm.googleapis.com", "push.services.mozilla.com", "push.apple.com", "notify.windows.com")

TEST_PUSH = {
    "title": "ApexPulse",
    "body": "Notifications work. Session reminders will look like this.",
    "url": "/settings",
    "tag": "test",
}


def is_push_endpoint(url):
    host = urlparse(url).hostname or ""
    return url.startswith("https://") and any(host == known or host.endswith(f".{known}") for known in PUSH_HOSTS)


class PushService:
    @property
    def configured(self):
        return bool(settings.VAPID_PUBLIC_KEY and settings.VAPID_PRIVATE_KEY)

    def subscribe(self, user, endpoint, p256dh, auth, user_agent=""):
        subscription, _ = PushSubscription.objects.update_or_create(
            endpoint=endpoint,
            defaults={"user": user, "p256dh": p256dh, "auth": auth, "user_agent": user_agent[:255]},
        )
        return subscription

    def unsubscribe(self, user, endpoint):
        user.push_subscriptions.filter(endpoint=endpoint).delete()

    def send(self, user, payload, ttl=15 * 60):
        return sum(self._deliver(subscription, payload, ttl) for subscription in list(user.push_subscriptions.all()))

    def remind(self, now=None):
        now = now or timezone.now()
        upcoming = list(
            Session.objects.filter(
                start_time__gt=now,
                start_time__lte=now + timedelta(minutes=max(LEADS)),
                event__is_cancelled=False,
                event__series__is_active=True,
            ).select_related("event__series")
        )
        if not upcoming:
            return 0
        users = get_user_model().objects.filter(push_subscriptions__isnull=False).distinct()
        sent = 0
        for user in users:
            leads = sorted(set(user.notify_minutes) & set(LEADS))
            if not leads:
                continue
            followed = {favorite.series_id for favorite in FavoritesService().followed_series(user)}
            done = set(
                PushDelivery.objects.filter(user=user, session__in=upcoming).values_list("session_id", "minutes")
            )
            for session in upcoming:
                if session.event.series_id not in followed:
                    continue
                if session.type in PRACTICE and not user.notify_practice:
                    continue
                minutes = max(1, round((session.start_time - now).total_seconds() / 60))
                due = [lead for lead in leads if minutes <= lead]
                if not due or (session.pk, due[0]) in done:
                    continue
                for lead in due:
                    PushDelivery.objects.get_or_create(user=user, session=session, minutes=lead)
                if self.send(user, self.reminder(session, minutes), ttl=minutes * 60):
                    sent += 1
        return sent

    @staticmethod
    def reminder(session, minutes):
        event = session.event
        when = "starts in 1 hour" if minutes >= 60 else f"starts in {minutes} min"
        return {
            "title": f"{event.name} · {session.name}",
            "body": f"{event.series.name} · {when}",
            "url": f"/events/{event.pk}",
            "tag": f"session-{session.pk}",
        }

    def _deliver(self, subscription, payload, ttl):
        try:
            webpush(
                subscription_info={
                    "endpoint": subscription.endpoint,
                    "keys": {"p256dh": subscription.p256dh, "auth": subscription.auth},
                },
                data=json.dumps(payload),
                vapid_private_key=settings.VAPID_PRIVATE_KEY,
                vapid_claims={"sub": settings.VAPID_SUBJECT},
                ttl=ttl,
                timeout=10,
            )
        except WebPushException as exc:
            status = exc.response.status_code if exc.response is not None else None
            if status in GONE:
                subscription.delete()
            else:
                logger.warning("Push %s failed: %s", subscription.pk, exc)
            return False
        except requests.RequestException as exc:
            logger.warning("Push %s failed: %s", subscription.pk, exc)
            return False
        return True
