from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

User = get_user_model()

PASSWORD = "Verstappen33!"


class LoginTests(APITestCase):
    def setUp(self):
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
