import base64
import hashlib
import hmac
import json

import requests
from django.conf import settings

from .models import CURRENCIES


class ProviderError(Exception):
    pass


class PaymentProvider:
    name = ""

    @property
    def configured(self):
        return False

    def subscribe(self, *, order_id, amount_cents, currency, description, start, result_url, server_url=""):
        raise NotImplementedError

    def verify(self, data, signature):
        raise NotImplementedError

    def decode(self, data):
        raise NotImplementedError

    def unsubscribe(self, order_id):
        raise NotImplementedError

    def status(self, order_id):
        raise NotImplementedError


class LiqPayProvider(PaymentProvider):
    name = "liqpay"
    checkout_url = "https://www.liqpay.ua/api/3/checkout"
    api_url = "https://www.liqpay.ua/api/request"

    def __init__(self, public_key=None, private_key=None, timeout=15):
        self.public_key = settings.LIQPAY_PUBLIC_KEY if public_key is None else public_key
        self.private_key = settings.LIQPAY_PRIVATE_KEY if private_key is None else private_key
        self.timeout = timeout

    @property
    def configured(self):
        return bool(self.public_key and self.private_key)

    def sign(self, data):
        raw = f"{self.private_key}{data}{self.private_key}".encode()
        return base64.b64encode(hashlib.sha1(raw).digest()).decode()

    def pack(self, params):
        body = {"version": 3, "public_key": self.public_key, **params}
        data = base64.b64encode(json.dumps(body).encode()).decode()
        return data, self.sign(data)

    def subscribe(self, *, order_id, amount_cents, currency, description, start, result_url, server_url=""):
        params = {
            "action": "subscribe",
            "subscribe": "1",
            "subscribe_date_start": start.strftime("%Y-%m-%d %H:%M:%S"),
            "subscribe_periodicity": "month",
            "amount": amount_cents / 100,
            "currency": CURRENCIES[currency],
            "description": description,
            "order_id": order_id,
            "result_url": result_url,
            "language": "en",
        }
        if server_url:
            params["server_url"] = server_url
        data, signature = self.pack(params)
        return {"url": self.checkout_url, "data": data, "signature": signature}

    def verify(self, data, signature):
        if not (self.configured and data and signature):
            return False
        return hmac.compare_digest(self.sign(data), signature)

    def decode(self, data):
        try:
            return json.loads(base64.b64decode(data))
        except ValueError as exc:
            raise ProviderError("Callback data is not valid JSON.") from exc

    def unsubscribe(self, order_id):
        return self._request({"action": "unsubscribe", "order_id": order_id})

    def status(self, order_id):
        return self._request({"action": "status", "order_id": order_id})

    def _request(self, params):
        if not self.configured:
            raise ProviderError("LiqPay keys are not set.")
        data, signature = self.pack(params)
        try:
            response = requests.post(self.api_url, data={"data": data, "signature": signature}, timeout=self.timeout)
            response.raise_for_status()
            payload = response.json()
        except (requests.RequestException, ValueError) as exc:
            raise ProviderError(f"LiqPay request failed: {exc}") from exc
        if payload.get("result") != "ok":
            raise ProviderError(payload.get("err_description") or payload.get("err_code") or "LiqPay error")
        return payload


def get_provider():
    return LiqPayProvider()
