import re
import smtplib
from datetime import timedelta
from unittest import mock

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core import mail
from django.core.cache import cache
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import FavoriteSeries
from billing.models import Plan, Subscription
from f1.models import Constructor, Driver
from schedule.models import Series

User = get_user_model()

PASSWORD = "Verstappen33!"
LOCAL_CACHE = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}


@override_settings(CACHES=LOCAL_CACHE)
class ApiTestCase(APITestCase):
    def setUp(self):
        cache.clear()

    def make_user(self, email="max@example.com", **extra):
        return User.objects.create_user(email=email, password=PASSWORD, **extra)

    def login(self, user):
        response = self.client.post("/api/auth/token/", {"email": user.email, "password": PASSWORD})
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")
        return response.data


class RegisterTests(ApiTestCase):
    def payload(self, **changes):
        data = {
            "email": "Lando@Example.com",
            "password": PASSWORD,
            "password_confirm": PASSWORD,
            "timezone": "Europe/Kyiv",
            "series": ["f1", "wec"],
            "consent": True,
        }
        data.update(changes)
        return data

    def test_register(self):
        response = self.client.post("/api/auth/register/", self.payload(), format="json")
        self.assertEqual(response.status_code, 201)
        self.assertIn("access", response.data)
        self.assertEqual(response.data["user"]["email"], "lando@example.com")
        user = User.objects.get()
        self.assertEqual(user.timezone, "Europe/Kyiv")
        self.assertIsNotNone(user.consent_at)
        self.assertEqual([f.series.code for f in user.favorite_series.all()], ["f1", "wec"])

    def test_email_taken_in_other_case(self):
        self.make_user(email="lando@example.com")
        response = self.client.post("/api/auth/register/", self.payload(), format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("email", response.data["fields"])

    def test_consent_required(self):
        response = self.client.post("/api/auth/register/", self.payload(consent=False), format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("consent", response.data["fields"])

    def test_unknown_timezone(self):
        response = self.client.post("/api/auth/register/", self.payload(timezone="Mars/Olympus"), format="json")
        self.assertIn("timezone", response.data["fields"])

    def test_more_than_three_series(self):
        series = ["f1", "wec", "dtm", "imsa"]
        response = self.client.post("/api/auth/register/", self.payload(series=series), format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("series", response.data["fields"])

    def test_unknown_series(self):
        response = self.client.post("/api/auth/register/", self.payload(series=["nascar"]), format="json")
        self.assertIn("series", response.data["fields"])

    def test_weak_password(self):
        payload = self.payload(password="12345678", password_confirm="12345678")
        response = self.client.post("/api/auth/register/", payload, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("password", response.data["fields"])
        self.assertFalse(User.objects.exists())

    def test_passwords_must_match(self):
        response = self.client.post("/api/auth/register/", self.payload(password_confirm="Norris4444!"), format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("password_confirm", response.data["fields"])
        self.assertFalse(User.objects.exists())

    def test_login_ignores_email_case(self):
        self.make_user(email="oscar@example.com")
        response = self.client.post("/api/auth/token/", {"email": "Oscar@Example.COM", "password": PASSWORD})
        self.assertEqual(response.status_code, 200)

    def test_login_attempts_are_limited(self):
        self.make_user()
        for _ in range(10):
            self.client.post("/api/auth/token/", {"email": "max@example.com", "password": "wrong"})
        response = self.client.post("/api/auth/token/", {"email": "max@example.com", "password": PASSWORD})
        self.assertEqual(response.status_code, 429)
        self.assertEqual(response.data["code"], "throttled")


class LogoutTests(ApiTestCase):
    def test_logout_blacklists_refresh(self):
        tokens = self.login(self.make_user())
        response = self.client.post("/api/auth/logout/", {"refresh": tokens["refresh"]})
        self.assertEqual(response.status_code, 204)
        again = self.client.post("/api/auth/token/refresh/", {"refresh": tokens["refresh"]})
        self.assertEqual(again.status_code, 401)

    def test_guest_cannot_logout(self):
        response = self.client.post("/api/auth/logout/", {"refresh": "x"})
        self.assertEqual(response.status_code, 401)

    def test_someone_elses_refresh(self):
        other = self.login(self.make_user(email="other@example.com"))
        self.login(self.make_user())
        response = self.client.post("/api/auth/logout/", {"refresh": other["refresh"]})
        self.assertEqual(response.status_code, 401)


class PasswordTests(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.user = self.make_user()

    def reset_link(self):
        self.client.post("/api/auth/password/reset/", {"email": "MAX@example.com"})
        uid, token = re.search(r"uid=([^&\s]+)&token=(\S+)", mail.outbox[-1].body).groups()
        return uid, token

    def test_unknown_email_looks_the_same(self):
        response = self.client.post("/api/auth/password/reset/", {"email": "nobody@example.com"})
        self.assertEqual(response.status_code, 204)
        self.assertEqual(len(mail.outbox), 0)

    def test_reset_sends_link(self):
        uid, token = self.reset_link()
        self.assertEqual(mail.outbox[0].to, ["max@example.com"])
        self.assertIn(f"{settings.FRONTEND_URL}/reset-password?uid={uid}&token={token}", mail.outbox[0].body)

    def test_reset_when_mail_is_down(self):
        error = smtplib.SMTPServerDisconnected("Connection unexpectedly closed")
        with mock.patch("accounts.services.send_mail", side_effect=error):
            with self.assertLogs("accounts.services", "WARNING"):
                response = self.client.post("/api/auth/password/reset/", {"email": "max@example.com"})
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data["code"], "email_unavailable")

    def test_reset_confirm(self):
        old = self.login(self.user)
        uid, token = self.reset_link()
        response = self.client.post(
            "/api/auth/password/reset/confirm/",
            {"uid": uid, "token": token, "new_password": "Norris4444!", "new_password_confirm": "Norris4444!"},
        )
        self.assertEqual(response.status_code, 204)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("Norris4444!"))
        self.assertEqual(self.client.post("/api/auth/token/refresh/", {"refresh": old["refresh"]}).status_code, 401)

    def test_link_works_once(self):
        uid, token = self.reset_link()
        data = {"uid": uid, "token": token, "new_password": "Norris4444!", "new_password_confirm": "Norris4444!"}
        self.client.post("/api/auth/password/reset/confirm/", data)
        again = {**data, "new_password": "Piastri81!x", "new_password_confirm": "Piastri81!x"}
        response = self.client.post("/api/auth/password/reset/confirm/", again)
        self.assertEqual(response.status_code, 400)
        self.assertIn("token", response.data["fields"])

    def test_reset_passwords_must_match(self):
        uid, token = self.reset_link()
        data = {"uid": uid, "token": token, "new_password": "Norris4444!", "new_password_confirm": "Norris4444"}
        response = self.client.post("/api/auth/password/reset/confirm/", data)
        self.assertEqual(response.status_code, 400)
        self.assertIn("new_password_confirm", response.data["fields"])
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(PASSWORD))

    def test_change_password(self):
        old = self.login(self.user)
        response = self.client.post(
            "/api/auth/password/change/",
            {"old_password": PASSWORD, "new_password": "Norris4444!", "new_password_confirm": "Norris4444!"},
        )
        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("Norris4444!"))
        self.assertEqual(self.client.post("/api/auth/token/refresh/", {"refresh": old["refresh"]}).status_code, 401)
        fresh = self.client.post("/api/auth/token/refresh/", {"refresh": response.data["refresh"]})
        self.assertEqual(fresh.status_code, 200)

    def test_change_with_wrong_old_password(self):
        self.login(self.user)
        response = self.client.post(
            "/api/auth/password/change/",
            {"old_password": "wrong", "new_password": "Norris4444!", "new_password_confirm": "Norris4444!"},
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("old_password", response.data["fields"])

    def test_change_passwords_must_match(self):
        self.login(self.user)
        response = self.client.post(
            "/api/auth/password/change/",
            {"old_password": PASSWORD, "new_password": "Norris4444!", "new_password_confirm": "Norris4444"},
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("new_password_confirm", response.data["fields"])
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(PASSWORD))


class MeTests(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.user = self.make_user()
        self.tokens = self.login(self.user)

    def test_profile(self):
        response = self.client.get("/api/me/")
        self.assertEqual(response.data["email"], "max@example.com")
        self.assertEqual(response.data["timezone"], "UTC")
        self.assertFalse(response.data["is_premium"])

    def test_change_timezone(self):
        response = self.client.patch("/api/me/", {"timezone": "America/New_York"})
        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual(self.user.timezone, "America/New_York")

    def test_change_name(self):
        response = self.client.patch("/api/me/", {"name": "  Ryiner "})
        self.assertEqual(response.data["name"], "Ryiner")
        self.user.refresh_from_db()
        self.assertEqual(self.user.first_name, "Ryiner")

    def test_name_is_short(self):
        response = self.client.patch("/api/me/", {"name": "R" * 41})
        self.assertEqual(response.status_code, 400)

    def test_email_is_read_only(self):
        self.client.patch("/api/me/", {"email": "new@example.com"})
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, "max@example.com")

    def test_bad_timezone(self):
        response = self.client.patch("/api/me/", {"timezone": "Kyiv"})
        self.assertEqual(response.status_code, 400)

    def test_guest(self):
        self.client.credentials()
        self.assertEqual(self.client.get("/api/me/").status_code, 401)

    def test_delete_needs_password(self):
        response = self.client.delete("/api/me/", {"password": "wrong"})
        self.assertEqual(response.status_code, 400)
        self.assertTrue(User.objects.filter(pk=self.user.pk).exists())

    def test_delete_account(self):
        FavoriteSeries.objects.create(user=self.user, series=Series.objects.get(code="f1"))
        response = self.client.delete("/api/me/", {"password": PASSWORD})
        self.assertEqual(response.status_code, 204)
        self.assertFalse(User.objects.filter(pk=self.user.pk).exists())
        self.assertFalse(FavoriteSeries.objects.exists())
        again = self.client.post("/api/auth/token/refresh/", {"refresh": self.tokens["refresh"]})
        self.assertEqual(again.status_code, 401)


class FavoritesTests(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.user = self.make_user()
        self.login(self.user)

    def put(self, codes):
        return self.client.put("/api/me/favorites/series/", {"series": codes}, format="json")

    def test_set_and_list(self):
        self.assertEqual(self.put(["wec", "f1"]).data["series"], ["wec", "f1"])
        self.assertEqual(self.client.get("/api/me/favorites/").data["series"], ["wec", "f1"])

    def test_kept_series_keep_their_place(self):
        self.put(["wec", "f1"])
        self.assertEqual(self.put(["dtm", "f1"]).data["series"], ["f1", "dtm"])

    def test_fourth_series_on_free(self):
        response = self.put(["f1", "wec", "dtm", "imsa"])
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.data["code"], "favorite_series_limit")
        self.assertFalse(self.user.favorite_series.exists())

    def test_premium_has_no_limit(self):
        Subscription.objects.create(
            user=self.user,
            plan=Plan.objects.get(code="premium_monthly"),
            next_charge_at=timezone.now() + timedelta(days=20),
        )
        response = self.put(["f1", "wec", "dtm", "imsa", "motogp"])
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data["series"]), 5)

    def test_unknown_code(self):
        response = self.put(["f1", "nascar"])
        self.assertEqual(response.status_code, 400)

    def test_clear(self):
        self.put(["f1"])
        self.assertEqual(self.put([]).data["series"], [])


class FavoriteDriversTests(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.user = self.make_user()
        self.login(self.user)
        Driver.objects.create(jolpica_id="norris", code="NOR", first_name="Lando", last_name="Norris")
        Constructor.objects.create(jolpica_id="mclaren", name="McLaren")

    def test_add_and_remove_driver(self):
        response = self.client.post("/api/me/favorites/drivers/", {"driver": "norris"}, format="json")
        self.assertEqual((response.status_code, response.data["drivers"]), (201, ["norris"]))
        self.client.post("/api/me/favorites/drivers/", {"driver": "norris"}, format="json")
        self.assertEqual(self.user.favorite_drivers.count(), 1)
        self.assertEqual(self.client.delete("/api/me/favorites/drivers/norris/").status_code, 204)
        self.assertEqual(self.client.get("/api/me/favorites/").data["drivers"], [])

    def test_add_constructor(self):
        response = self.client.post("/api/me/favorites/constructors/", {"constructor": "mclaren"}, format="json")
        self.assertEqual(response.data, {"series": [], "drivers": [], "constructors": ["mclaren"]})

    def test_unknown_driver(self):
        response = self.client.post("/api/me/favorites/drivers/", {"driver": "senna"}, format="json")
        self.assertEqual((response.status_code, list(response.data["fields"])), (400, ["driver"]))

    def test_removing_missing_driver_is_fine(self):
        self.assertEqual(self.client.delete("/api/me/favorites/drivers/senna/").status_code, 204)
