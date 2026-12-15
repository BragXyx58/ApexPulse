import hashlib
import hmac
import json
import time

import requests
from django.conf import settings


class ProviderError(Exception):
    pass


class PaymentProvider:
    name = ""

    @property
    def configured(self):
        return False

    def create_checkout(self, *, order_id, amount_cents, currency, product, email, success_url, cancel_url):
        raise NotImplementedError

    def checkout(self, checkout_id):
        raise NotImplementedError

    def subscription(self, subscription_id):
        raise NotImplementedError

    def cancel(self, subscription_id, at_period_end=True):
        raise NotImplementedError

    def event(self, payload, signature):
        raise NotImplementedError


def period_end(subscription):
    if not isinstance(subscription, dict):
        return None
    items = subscription.get("items", {}).get("data", [])
    return (items[0].get("current_period_end") if items else None) or subscription.get("current_period_end")


def invoice_subscription(invoice):
    details = (invoice.get("parent") or {}).get("subscription_details") or {}
    return details.get("subscription") or invoice.get("subscription")


class StripeProvider(PaymentProvider):
    name = "stripe"
    api_url = "https://api.stripe.com/v1"
    tolerance = 300

    def __init__(self, secret_key=None, webhook_secret=None, timeout=15):
        self.secret_key = settings.STRIPE_SECRET_KEY if secret_key is None else secret_key
        self.webhook_secret = settings.STRIPE_WEBHOOK_SECRET if webhook_secret is None else webhook_secret
        self.timeout = timeout

    @property
    def configured(self):
        return bool(self.secret_key)

    def create_checkout(self, *, order_id, amount_cents, currency, product, email, success_url, cancel_url):
        session = self._request(
            "POST",
            "/checkout/sessions",
            {
                "mode": "subscription",
                "line_items[0][quantity]": 1,
                "line_items[0][price_data][currency]": currency.lower(),
                "line_items[0][price_data][unit_amount]": amount_cents,
                "line_items[0][price_data][recurring][interval]": "month",
                "line_items[0][price_data][product_data][name]": product,
                "customer_email": email,
                "client_reference_id": order_id,
                "metadata[order_id]": order_id,
                "subscription_data[metadata][order_id]": order_id,
                "success_url": success_url,
                "cancel_url": cancel_url,
            },
        )
        return {"id": session["id"], "url": session["url"]}

    def checkout(self, checkout_id):
        session = self._request("GET", f"/checkout/sessions/{checkout_id}", {"expand[]": "subscription"})
        subscription = session.get("subscription")
        return {
            "paid": session.get("status") == "complete" and session.get("payment_status") == "paid",
            "order_id": session.get("client_reference_id"),
            "subscription": subscription.get("id") if isinstance(subscription, dict) else subscription,
            "invoice": session.get("invoice"),
            "amount_cents": session.get("amount_total"),
            "period_end": period_end(subscription),
        }

    def subscription(self, subscription_id):
        subscription = self._request("GET", f"/subscriptions/{subscription_id}", {})
        return {
            "status": subscription.get("status"),
            "period_end": period_end(subscription),
            "cancel_at_period_end": subscription.get("cancel_at_period_end", False),
            "invoice": subscription.get("latest_invoice"),
        }

    def cancel(self, subscription_id, at_period_end=True):
        if at_period_end:
            return self._request("POST", f"/subscriptions/{subscription_id}", {"cancel_at_period_end": "true"})
        return self._request("DELETE", f"/subscriptions/{subscription_id}", {})

    def event(self, payload, signature):
        if not (self.webhook_secret and payload and signature):
            raise ProviderError("Missing signature.")
        fields = [part.split("=", 1) for part in signature.split(",") if "=" in part]
        stamp = next((value for name, value in fields if name == "t"), "")
        signatures = [value for name, value in fields if name == "v1"]
        if not stamp.isdigit() or abs(time.time() - int(stamp)) > self.tolerance:
            raise ProviderError("Signature is too old.")
        expected = hmac.new(self.webhook_secret.encode(), f"{stamp}.".encode() + payload, hashlib.sha256).hexdigest()
        if not any(hmac.compare_digest(expected, value) for value in signatures):
            raise ProviderError("Signature does not match.")
        try:
            return json.loads(payload)
        except ValueError as exc:
            raise ProviderError("Event is not valid JSON.") from exc

    def _request(self, method, path, params):
        if not self.configured:
            raise ProviderError("Stripe key is not set.")
        query = method == "GET"
        try:
            response = requests.request(
                method,
                f"{self.api_url}{path}",
                auth=(self.secret_key, ""),
                params=params if query else None,
                data=None if query else params,
                timeout=self.timeout,
            )
            payload = response.json()
        except (requests.RequestException, ValueError) as exc:
            raise ProviderError(f"Stripe request failed: {exc}") from exc
        if response.status_code >= 400:
            raise ProviderError(payload.get("error", {}).get("message") or f"Stripe error {response.status_code}")
        return payload


def get_provider():
    return StripeProvider()
