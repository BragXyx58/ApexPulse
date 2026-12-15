import base64
import json
from datetime import datetime

import requests
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.serialization import load_pem_public_key
from django.conf import settings
from django.core.cache import cache


class ProviderError(Exception):
    pass


class PaymentProvider:
    name = ""

    @property
    def configured(self):
        return False

    def create_checkout(self, *, amount_cents, currency, redirect_url, webhook_url=""):
        raise NotImplementedError

    def subscription(self, subscription_id):
        raise NotImplementedError

    def charges(self, subscription_id, since):
        raise NotImplementedError

    def cancel(self, subscription_id):
        raise NotImplementedError

    def event(self, payload, signature):
        raise NotImplementedError


def parse_time(value):
    return datetime.fromisoformat(value) if value else None


class MonobankProvider(PaymentProvider):
    name = "monobank"
    api_url = "https://api.monobank.ua"
    interval = "1m"
    key_cache = "monobank-pubkey"
    key_ttl = 60 * 60 * 24
    key_refresh = "monobank-pubkey-refresh"

    def __init__(self, token=None, timeout=15):
        self.token = settings.MONOBANK_TOKEN if token is None else token
        self.timeout = timeout

    @property
    def configured(self):
        return bool(self.token)

    def create_checkout(self, *, amount_cents, currency, redirect_url, webhook_url=""):
        body = {"amount": amount_cents, "ccy": currency, "interval": self.interval, "redirectUrl": redirect_url}
        if webhook_url:
            body["webHookUrls"] = {"chargeUrl": webhook_url, "statusUrl": webhook_url}
        created = self._request("POST", "/api/merchant/subscription/create", body)
        return {"id": created["subscriptionId"], "url": created["pageUrl"]}

    def subscription(self, subscription_id):
        remote = self._request("GET", "/api/merchant/subscription/status", params={"subscriptionId": subscription_id})
        summary = remote.get("summary") or {}
        return {
            "active": remote.get("status") == "active",
            "paid": summary.get("totalPaid", 0),
            "failed": summary.get("totalFailed", 0),
            "next_charge": parse_time(remote.get("nextChargeDate")),
        }

    def charges(self, subscription_id, since):
        params = {"subscriptionId": subscription_id, "dateFrom": since.isoformat(timespec="seconds")}
        found = self._request("GET", "/api/merchant/subscription/payments", params=params)
        result = []
        for item in found.get("payments") or []:
            charged_at = parse_time(item.get("chargedAt"))
            if charged_at is None:
                continue
            result.append(
                {
                    "id": f"{subscription_id}-{int(charged_at.timestamp())}",
                    "status": item.get("status"),
                    "amount_cents": item.get("amount"),
                    "charged_at": charged_at,
                }
            )
        return sorted(result, key=lambda charge: charge["charged_at"])

    def cancel(self, subscription_id):
        body = {"subscriptionId": subscription_id, "action": "cancel"}
        return self._request("POST", "/api/merchant/subscription/edit", body)

    def event(self, payload, signature):
        if not (payload and signature):
            raise ProviderError("Missing signature.")
        try:
            sign = base64.b64decode(signature)
        except ValueError as exc:
            raise ProviderError("Signature is not base64.") from exc
        if not self._verify(self._key(), payload, sign):
            if not cache.add(self.key_refresh, True, 60 * 60) or not self._verify(self._key(fresh=True), payload, sign):
                raise ProviderError("Signature does not match.")
        try:
            return json.loads(payload)
        except ValueError as exc:
            raise ProviderError("Event is not valid JSON.") from exc

    def _key(self, fresh=False):
        key = None if fresh else cache.get(self.key_cache)
        if key is None:
            key = self._request("GET", "/api/merchant/pubkey")["key"]
            cache.set(self.key_cache, key, self.key_ttl)
        return key

    @staticmethod
    def _verify(key, payload, sign):
        try:
            load_pem_public_key(base64.b64decode(key)).verify(sign, payload, ec.ECDSA(hashes.SHA256()))
        except (InvalidSignature, ValueError, TypeError):
            return False
        return True

    def _request(self, method, path, body=None, params=None):
        if not self.configured:
            raise ProviderError("monobank token is not set.")
        try:
            response = requests.request(
                method,
                f"{self.api_url}{path}",
                headers={"X-Token": self.token},
                json=body,
                params=params,
                timeout=self.timeout,
            )
            payload = response.json() if response.content else {}
        except (requests.RequestException, ValueError) as exc:
            raise ProviderError(f"monobank request failed: {exc}") from exc
        if response.status_code >= 400:
            raise ProviderError(payload.get("errText") or f"monobank error {response.status_code}")
        return payload


def get_provider():
    return MonobankProvider()
