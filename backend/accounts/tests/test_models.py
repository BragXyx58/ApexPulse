from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import IntegrityError
from django.test import TestCase, override_settings
from rest_framework.test import APITestCase

from accounts.models import FavoriteSeries
from schedule.models import Series

User = get_user_model()

PASSWORD = "Verstappen33!"


@override_settings(CACHES={"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}})
class LoginTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(email="max@example.com", password=PASSWORD)

    def login(self, password=PASSWORD):
        return self.client.post("/api/auth/token/", {"email": "max@example.com", "password": password})

    def test_username_defaults_to_email(self):
        self.assertEqual(self.user.username, "max@example.com")

    def test_login_with_email(self):
        response = self.login()
        self.assertEqual(response.status_code, 200)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)

    def test_wrong_password(self):
        response = self.login("wrong-password")
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.data["code"], "no_active_account")

    def test_old_refresh_is_blacklisted_after_rotation(self):
        refresh = self.login().data["refresh"]

        first = self.client.post("/api/auth/token/refresh/", {"refresh": refresh})
        self.assertEqual(first.status_code, 200)
        self.assertNotEqual(first.data["refresh"], refresh)

        again = self.client.post("/api/auth/token/refresh/", {"refresh": refresh})
        self.assertEqual(again.status_code, 401)


class ProfileTests(TestCase):
    def test_defaults(self):
        user = User.objects.create_user(email="oscar@example.com", password=PASSWORD)
        self.assertEqual(user.timezone, "UTC")
        self.assertIsNotNone(user.ics_token)
        self.assertIsNone(user.consent_at)

    def test_ics_tokens_differ(self):
        first = User.objects.create_user(email="a@example.com", password=PASSWORD)
        second = User.objects.create_user(email="b@example.com", password=PASSWORD)
        self.assertNotEqual(first.ics_token, second.ics_token)


class FavoriteSeriesTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(email="charles@example.com", password=PASSWORD)

    def test_kept_in_order_of_adding(self):
        for code in ["wec", "f1", "dtm"]:
            FavoriteSeries.objects.create(user=self.user, series=Series.objects.get(code=code))
        codes = [fav.series.code for fav in self.user.favorite_series.all()]
        self.assertEqual(codes, ["wec", "f1", "dtm"])

    def test_same_series_twice(self):
        f1 = Series.objects.get(code="f1")
        FavoriteSeries.objects.create(user=self.user, series=f1)
        with self.assertRaises(IntegrityError):
            FavoriteSeries.objects.create(user=self.user, series=f1)


class UserAdminTests(TestCase):
    def test_create_user_in_admin(self):
        admin = User.objects.create_superuser(email="admin@example.com", password=PASSWORD)
        self.client.force_login(admin)
        response = self.client.post(
            "/admin/accounts/user/add/",
            {
                "email": "lando@example.com",
                "password1": "Norris4444!",
                "password2": "Norris4444!",
                "usable_password": "true",
                "favorite_series-TOTAL_FORMS": 0,
                "favorite_series-INITIAL_FORMS": 0,
                "favorite_drivers-TOTAL_FORMS": 0,
                "favorite_drivers-INITIAL_FORMS": 0,
                "favorite_constructors-TOTAL_FORMS": 0,
                "favorite_constructors-INITIAL_FORMS": 0,
                "dashboard_blocks-TOTAL_FORMS": 0,
                "dashboard_blocks-INITIAL_FORMS": 0,
            },
        )
        self.assertEqual(response.status_code, 302)
        self.assertEqual(User.objects.get(email="lando@example.com").username, "lando@example.com")
