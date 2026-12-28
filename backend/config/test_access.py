from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from billing.models import Plan, Subscription

User = get_user_model()

LOCAL_CACHE = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}

PUBLIC = [
    ("get", "/api/series/"),
    ("get", "/api/calendar/"),
    ("get", "/api/search/?q=monaco"),
    ("get", "/api/plans/"),
]

FREE = [
    ("post", "/api/auth/logout/"),
    ("post", "/api/auth/password/change/"),
    ("get", "/api/me/"),
    ("patch", "/api/me/"),
    ("delete", "/api/me/"),
    ("get", "/api/me/favorites/"),
    ("put", "/api/me/favorites/series/"),
    ("post", "/api/me/favorites/drivers/"),
    ("delete", "/api/me/favorites/drivers/max_verstappen/"),
    ("post", "/api/me/favorites/constructors/"),
    ("delete", "/api/me/favorites/constructors/ferrari/"),
    ("get", "/api/me/ics/"),
    ("post", "/api/me/ics/regenerate/"),
    ("get", "/api/me/push/"),
    ("patch", "/api/me/push/"),
    ("post", "/api/me/push/subscriptions/"),
    ("delete", "/api/me/push/subscriptions/"),
    ("post", "/api/me/push/test/"),
    ("get", "/api/f1/seasons/"),
    ("get", "/api/f1/seasons/2026/events/"),
    ("get", "/api/f1/events/999999/results/"),
    ("get", "/api/f1/events/999999/race-control/"),
    ("get", "/api/f1/standings/drivers/"),
    ("get", "/api/f1/standings/constructors/"),
    ("get", "/api/f1/drivers/"),
    ("get", "/api/f1/drivers/max_verstappen/"),
    ("get", "/api/f1/constructors/"),
    ("get", "/api/f1/constructors/ferrari/"),
    ("post", "/api/billing/checkout/"),
    ("get", "/api/billing/subscription/"),
    ("get", "/api/billing/payments/"),
    ("post", "/api/billing/payments/check/"),
]

PREMIUM = [
    ("get", "/api/me/dashboard/"),
    ("put", "/api/me/dashboard/"),
    ("get", "/api/f1/drivers/nobody/stats/"),
    ("get", "/api/f1/rivalry/"),
    ("get", "/api/f1/sessions/999999/pace/"),
    ("get", "/api/f1/sessions/999999/telemetry/"),
    ("get", "/api/f1/sessions/999999/strategy/"),
    ("get", "/api/f1/sessions/999999/overview/"),
    ("get", "/api/reports/"),
    ("get", "/api/reports/999999/pdf/"),
    ("post", "/api/billing/subscription/cancel/"),
]

FREE_READS = [(method, url) for method, url in FREE if method == "get"]
PREMIUM_READS = [(method, url) for method, url in PREMIUM if method == "get"]


@override_settings(CACHES=LOCAL_CACHE)
class AccessMatrixTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.free = User.objects.create_user(email="free@example.com", password="Verstappen33!")
        cls.premium = User.objects.create_user(email="premium@example.com", password="Verstappen33!")
        Subscription.objects.create(
            user=cls.premium,
            plan=Plan.objects.get(code="premium_monthly"),
            next_charge_at=timezone.now() + timedelta(days=20),
        )

    def call(self, method, url, user=None):
        cache.clear()
        self.client.force_authenticate(user)
        return getattr(self.client, method)(url, format="json")

    def test_guest_has_to_sign_in(self):
        for method, url in FREE + PREMIUM:
            with self.subTest(method=method, url=url):
                self.assertEqual(self.call(method, url).status_code, 401)

    def test_guest_sees_public_pages(self):
        for method, url in PUBLIC:
            with self.subTest(url=url):
                self.assertEqual(self.call(method, url).status_code, 200)

    def test_free_gets_premium_required(self):
        for method, url in PREMIUM:
            with self.subTest(method=method, url=url):
                response = self.call(method, url, self.free)
                self.assertEqual(response.status_code, 403)
                self.assertEqual(response.data["code"], "premium_required")
                self.assertEqual(response.data["pricing_url"], "/pricing")

    def test_free_is_let_in(self):
        for method, url in FREE_READS:
            with self.subTest(url=url):
                self.assertNotIn(self.call(method, url, self.free).status_code, (401, 403))

    def test_premium_is_let_in(self):
        for method, url in FREE_READS + PREMIUM_READS:
            with self.subTest(url=url):
                self.assertNotIn(self.call(method, url, self.premium).status_code, (401, 403))
