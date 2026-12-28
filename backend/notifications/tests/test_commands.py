from io import StringIO

from cryptography.hazmat.primitives import serialization
from django.core.management import call_command
from django.test import SimpleTestCase
from py_vapid import Vapid, b64urlencode


class GenerateVapidKeysTests(SimpleTestCase):
    def test_prints_a_pair_that_signs(self):
        out = StringIO()
        call_command("generate_vapid_keys", stdout=out)
        keys = dict(line.split("=", 1) for line in out.getvalue().split())
        self.assertEqual(set(keys), {"VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"})

        vapid = Vapid.from_string(keys["VAPID_PRIVATE_KEY"])
        public = vapid.public_key.public_bytes(
            serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint
        )
        self.assertEqual(b64urlencode(public), keys["VAPID_PUBLIC_KEY"])
        headers = vapid.sign({"sub": "mailto:test@example.com", "aud": "https://fcm.googleapis.com"})
        self.assertTrue(headers["Authorization"].startswith("vapid "))
