import json
from datetime import timedelta
from unittest import mock

import requests
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone
from pywebpush import WebPushException

from accounts.models import FavoriteSeries
from notifications.models import PushDelivery, PushSubscription
from notifications.services import PushService
from schedule.models import Event, Series, Session

User = get_user_model()


@override_settings(VAPID_PUBLIC_KEY="public-key", VAPID_PRIVATE_KEY="private-key")
class RemindTests(TestCase):
    def setUp(self):
        self.now = timezone.now().replace(microsecond=0)
        self.user = User.objects.create_user(email="max@example.com", password="Verstappen33!")
        PushSubscription.objects.create(user=self.user, endpoint="https://fcm.googleapis.com/1", p256dh="k", auth="a")
        self.f1 = Series.objects.get(code="f1")
        FavoriteSeries.objects.create(user=self.user, series=self.f1)
        self.event = self.make_event(self.f1, "Chinese Grand Prix")

    def make_event(self, series, name, **extra):
        today = timezone.localdate()
        return Event.objects.create(
            series=series, season=today.year, round=2, name=name, start_date=today, end_date=today, **extra
        )

    def session(self, kind, minutes, event=None, name=None):
        return Session.objects.create(
            event=event or self.event,
            type=kind,
            name=name or Session.Type(kind).label,
            start_time=self.now + timedelta(minutes=minutes),
        )

    def payloads(self, webpush):
        return [json.loads(call.kwargs["data"]) for call in webpush.call_args_list]

    @mock.patch("notifications.services.webpush")
    def test_reminds_about_the_next_session_once(self, webpush):
        quali = self.session(Session.Type.QUALIFYING, 15)
        self.assertEqual(PushService().remind(self.now), 1)
        self.assertEqual(
            self.payloads(webpush),
            [
                {
                    "title": "Chinese Grand Prix · Qualifying",
                    "body": "F1 · starts in 15 min",
                    "url": f"/events/{self.event.pk}",
                    "tag": f"session-{quali.pk}",
                }
            ],
        )
        self.assertEqual(PushService().remind(self.now + timedelta(minutes=1)), 0)
        self.assertEqual(webpush.call_count, 1)
        self.assertTrue(PushDelivery.objects.filter(user=self.user, session=quali).exists())

    @mock.patch("notifications.services.webpush")
    def test_window_is_the_next_fifteen_minutes(self, webpush):
        self.session(Session.Type.RACE, 16)
        self.session(Session.Type.SPRINT, 0)
        self.session(Session.Type.SPRINT_QUALI, -5)
        self.assertEqual(PushService().remind(self.now), 0)
        webpush.assert_not_called()

    @mock.patch("notifications.services.webpush")
    def test_practice_only_when_switched_on(self, webpush):
        self.session(Session.Type.FP1, 10)
        self.assertEqual(PushService().remind(self.now), 0)
        self.user.notify_practice = True
        self.user.save()
        PushDelivery.objects.all().delete()
        self.assertEqual(PushService().remind(self.now), 1)

    @mock.patch("notifications.services.webpush")
    def test_only_followed_series_and_live_events(self, webpush):
        wec = Series.objects.get(code="wec")
        self.session(Session.Type.RACE, 10, event=self.make_event(wec, "Qatar 1812 km"))
        self.session(Session.Type.RACE, 10, event=self.make_event(self.f1, "Bahrain Grand Prix", is_cancelled=True))
        self.assertEqual(PushService().remind(self.now), 0)
        webpush.assert_not_called()

    @mock.patch("notifications.services.webpush")
    def test_free_account_gets_first_three_series(self, webpush):
        for code in ["motogp", "wec", "dtm"]:
            FavoriteSeries.objects.create(user=self.user, series=Series.objects.get(code=code))
        dtm = Series.objects.get(code="dtm")
        self.session(Session.Type.RACE, 10, event=self.make_event(dtm, "Norisring"))
        self.assertEqual(PushService().remind(self.now), 0)

    @mock.patch("notifications.services.webpush")
    def test_users_without_devices_are_skipped(self, webpush):
        PushSubscription.objects.all().delete()
        self.session(Session.Type.RACE, 10)
        self.assertEqual(PushService().remind(self.now), 0)
        self.assertFalse(PushDelivery.objects.exists())

    @mock.patch("notifications.services.webpush")
    def test_one_reminder_for_each_chosen_time(self, webpush):
        self.user.notify_minutes = [60, 15]
        self.user.save()
        self.session(Session.Type.RACE, 60)
        self.assertEqual(PushService().remind(self.now), 1)
        self.assertEqual(PushService().remind(self.now + timedelta(minutes=30)), 0)
        self.assertEqual(PushService().remind(self.now + timedelta(minutes=45)), 1)
        self.assertEqual(PushService().remind(self.now + timedelta(minutes=50)), 0)
        bodies = [payload["body"] for payload in self.payloads(webpush)]
        self.assertEqual(bodies, ["F1 · starts in 1 hour", "F1 · starts in 15 min"])
        self.assertEqual(webpush.call_args_list[0].kwargs["ttl"], 3600)

    @mock.patch("notifications.services.webpush")
    def test_late_choice_sends_a_single_reminder(self, webpush):
        self.user.notify_minutes = [60, 30, 15]
        self.user.save()
        race = self.session(Session.Type.RACE, 10)
        self.assertEqual(PushService().remind(self.now), 1)
        self.assertEqual(self.payloads(webpush)[0]["body"], "F1 · starts in 10 min")
        self.assertEqual(
            sorted(PushDelivery.objects.filter(session=race).values_list("minutes", flat=True)), [15, 30, 60]
        )
        self.assertEqual(PushService().remind(self.now + timedelta(minutes=5)), 0)

    @mock.patch("notifications.services.webpush")
    def test_no_times_chosen_means_no_reminders(self, webpush):
        self.user.notify_minutes = []
        self.user.save()
        self.session(Session.Type.RACE, 10)
        self.assertEqual(PushService().remind(self.now), 0)
        webpush.assert_not_called()


@override_settings(VAPID_PUBLIC_KEY="public-key", VAPID_PRIVATE_KEY="private-key")
class DeliverTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(email="max@example.com", password="Verstappen33!")
        self.device = PushSubscription.objects.create(
            user=self.user, endpoint="https://fcm.googleapis.com/1", p256dh="k", auth="a"
        )

    def failure(self, status):
        return WebPushException("Push failed", response=mock.Mock(status_code=status))

    def test_device_that_is_gone_is_removed(self):
        for status in (404, 410):
            with self.subTest(status=status), mock.patch(
                "notifications.services.webpush", side_effect=self.failure(status)
            ):
                device = PushSubscription.objects.create(
                    user=self.user, endpoint=f"https://fcm.googleapis.com/{status}", p256dh="k", auth="a"
                )
                PushService().send(self.user, {"title": "Test"})
                self.assertFalse(PushSubscription.objects.filter(pk=device.pk).exists())

    def test_other_failures_keep_the_device(self):
        for error in (self.failure(500), requests.ConnectionError("down")):
            with self.subTest(error=error), mock.patch("notifications.services.webpush", side_effect=error):
                with self.assertLogs("notifications.services", "WARNING") as logs:
                    self.assertEqual(PushService().send(self.user, {"title": "Test"}), 0)
                self.assertIn(f"Push {self.device.pk} failed", logs.output[0])
        self.assertTrue(PushSubscription.objects.filter(pk=self.device.pk).exists())
