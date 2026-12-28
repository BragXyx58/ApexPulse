from unittest import mock

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import override_settings
from rest_framework.test import APITestCase

from notifications.models import PushSubscription

User = get_user_model()

LOCAL_CACHE = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
VAPID = {"VAPID_PUBLIC_KEY": "public-key", "VAPID_PRIVATE_KEY": "private-key"}
ENDPOINT = "https://fcm.googleapis.com/fcm/send/device-1"


def subscription(endpoint=ENDPOINT):
    return {"endpoint": endpoint, "keys": {"p256dh": "client-key", "auth": "client-auth"}}


@override_settings(CACHES=LOCAL_CACHE, **VAPID)
class PushApiTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(email="max@example.com", password="Verstappen33!")
        self.client.force_authenticate(self.user)

    def test_state(self):
        response = self.client.get("/api/me/push/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, {"public_key": "public-key", "practice": False, "minutes": [15], "devices": 0})

    def test_subscribe(self):
        response = self.client.post(
            "/api/me/push/subscriptions/", subscription(), format="json", HTTP_USER_AGENT="Mozilla/5.0 (iPad)"
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["devices"], 1)
        saved = PushSubscription.objects.get()
        self.assertEqual((saved.user, saved.p256dh, saved.auth), (self.user, "client-key", "client-auth"))
        self.assertEqual(saved.user_agent, "Mozilla/5.0 (iPad)")

    def test_same_device_moves_to_the_new_account(self):
        other = User.objects.create_user(email="lando@example.com", password="Verstappen33!")
        PushSubscription.objects.create(user=other, endpoint=ENDPOINT, p256dh="old", auth="old")
        self.client.post("/api/me/push/subscriptions/", subscription(), format="json")
        saved = PushSubscription.objects.get()
        self.assertEqual((saved.user, saved.p256dh), (self.user, "client-key"))

    def test_subscribe_accepts_known_push_services_only(self):
        for endpoint in [
            "http://backend:8000/api/me/",
            "https://example.com/push",
            "http://fcm.googleapis.com/fcm/send/1",
            "https://fcm.googleapis.com.evil.com/1",
        ]:
            with self.subTest(endpoint=endpoint):
                response = self.client.post("/api/me/push/subscriptions/", subscription(endpoint), format="json")
                self.assertEqual(response.status_code, 400)
        for endpoint in [
            "https://web.push.apple.com/QGuQyavXutnMH",
            "https://updates.push.services.mozilla.com/wpush/v2/abc",
            "https://wns2-am3p.notify.windows.com/w/?token=abc",
        ]:
            with self.subTest(endpoint=endpoint):
                response = self.client.post("/api/me/push/subscriptions/", subscription(endpoint), format="json")
                self.assertEqual(response.status_code, 201)
        self.assertFalse(PushSubscription.objects.exclude(endpoint__startswith="https://").exists())

    def test_unsubscribe_removes_only_own_device(self):
        other = User.objects.create_user(email="lando@example.com", password="Verstappen33!")
        PushSubscription.objects.create(user=self.user, endpoint=ENDPOINT, p256dh="k", auth="a")
        PushSubscription.objects.create(user=other, endpoint=f"{ENDPOINT}-2", p256dh="k", auth="a")
        response = self.client.delete("/api/me/push/subscriptions/", {"endpoint": f"{ENDPOINT}-2"}, format="json")
        self.assertEqual(response.data["devices"], 1)
        response = self.client.delete("/api/me/push/subscriptions/", {"endpoint": ENDPOINT}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["devices"], 0)
        self.assertEqual(list(PushSubscription.objects.values_list("user", flat=True)), [other.pk])

    def test_practice_switch(self):
        response = self.client.patch("/api/me/push/", {"practice": True}, format="json")
        self.assertEqual(response.data["practice"], True)
        self.user.refresh_from_db()
        self.assertTrue(self.user.notify_practice)
        self.assertEqual(self.user.notify_minutes, [15])
        self.assertEqual(self.client.patch("/api/me/push/", {}, format="json").status_code, 400)

    def test_reminder_times(self):
        response = self.client.patch("/api/me/push/", {"minutes": [15, 60, 15]}, format="json")
        self.assertEqual(response.data["minutes"], [60, 15])
        self.user.refresh_from_db()
        self.assertEqual((self.user.notify_minutes, self.user.notify_practice), ([60, 15], False))
        self.assertEqual(self.client.patch("/api/me/push/", {"minutes": []}, format="json").data["minutes"], [])
        for wrong in ([45], [5], "15"):
            with self.subTest(minutes=wrong):
                self.assertEqual(self.client.patch("/api/me/push/", {"minutes": wrong}, format="json").status_code, 400)

    @override_settings(VAPID_PUBLIC_KEY="", VAPID_PRIVATE_KEY="")
    def test_server_without_keys(self):
        self.assertEqual(self.client.get("/api/me/push/").data["public_key"], "")
        response = self.client.post("/api/me/push/subscriptions/", subscription(), format="json")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data["code"], "push_unavailable")
        self.assertEqual(self.client.post("/api/me/push/test/").data["code"], "push_unavailable")

    def test_test_needs_a_device(self):
        response = self.client.post("/api/me/push/test/")
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.data["code"], "no_push_subscription")

    @mock.patch("notifications.services.webpush")
    def test_test_push(self, webpush):
        PushSubscription.objects.create(user=self.user, endpoint=ENDPOINT, p256dh="k", auth="a")
        response = self.client.post("/api/me/push/test/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, {"sent": 1})
        kwargs = webpush.call_args.kwargs
        self.assertEqual(kwargs["subscription_info"], {"endpoint": ENDPOINT, "keys": {"p256dh": "k", "auth": "a"}})
        self.assertEqual(kwargs["vapid_private_key"], "private-key")
        self.assertIn('"url": "/settings"', kwargs["data"])

    @mock.patch("notifications.services.webpush")
    def test_test_push_is_limited(self, webpush):
        PushSubscription.objects.create(user=self.user, endpoint=ENDPOINT, p256dh="k", auth="a")
        codes = [self.client.post("/api/me/push/test/").status_code for _ in range(4)]
        self.assertEqual(codes, [200, 200, 200, 429])
        self.assertEqual(webpush.call_count, 3)
