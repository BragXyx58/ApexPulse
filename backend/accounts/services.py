import logging

from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import send_mail
from django.db import transaction
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

from billing.services import SubscriptionService
from config.exceptions import EmailUnavailable, FavoriteSeriesLimit

from .models import FavoriteConstructor, FavoriteDriver, FavoriteSeries

logger = logging.getLogger(__name__)


def blacklist_all_tokens(user):
    for token in OutstandingToken.objects.filter(user=user):
        BlacklistedToken.objects.get_or_create(token=token)


class FavoritesService:
    FREE_SERIES_LIMIT = 3

    def series_limit(self, user):
        return None if user.is_premium() else self.FREE_SERIES_LIMIT

    def followed_series(self, user):
        return list(user.favorite_series.order_by("created_at", "id")[: self.series_limit(user)])

    def add_series(self, user, series, limit=None):
        if user.favorite_series.filter(series=series).exists():
            return
        if limit is None:
            limit = self.series_limit(user)
        if limit is not None and user.favorite_series.count() >= limit:
            raise FavoriteSeriesLimit()
        FavoriteSeries.objects.create(user=user, series=series)

    @transaction.atomic
    def set_series(self, user, series_list):
        limit = self.series_limit(user)
        if limit is not None and len(series_list) > limit:
            raise FavoriteSeriesLimit()
        user.favorite_series.exclude(series__in=series_list).delete()
        for series in series_list:
            self.add_series(user, series, limit)

    def add_driver(self, user, driver):
        FavoriteDriver.objects.get_or_create(user=user, driver=driver)

    def add_constructor(self, user, constructor):
        FavoriteConstructor.objects.get_or_create(user=user, constructor=constructor)


class AccountDeletionService:
    @transaction.atomic
    def delete(self, user):
        SubscriptionService().cancel_for_deletion(user)
        self._anonymize_payments(user)
        blacklist_all_tokens(user)
        user.delete()

    def _anonymize_payments(self, user):
        user.payments.update(user=None)


class PasswordResetService:
    def send_link(self, user):
        uid = urlsafe_base64_encode(force_bytes(user.pk))
        token = default_token_generator.make_token(user)
        link = f"{settings.FRONTEND_URL}/reset-password?uid={uid}&token={token}"
        try:
            send_mail(
                subject="Reset your ApexPulse password",
                message=(
                    "Someone asked to reset the password for your ApexPulse account.\n\n"
                    f"To choose a new password, open this link:\n{link}\n\n"
                    "The link works once and expires in 3 days. If it wasn't you, just ignore this email."
                ),
                from_email=None,
                recipient_list=[user.email],
            )
        except OSError as exc:
            logger.warning("Password reset email for %s failed: %s", user.pk, exc)
            raise EmailUnavailable() from exc
