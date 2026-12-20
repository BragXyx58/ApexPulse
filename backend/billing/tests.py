import base64
import json
from datetime import datetime, timedelta
from datetime import timezone as dt_timezone
from unittest import mock

import requests
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import FavoriteSeries
from schedule.models import Series

from .models import Payment, Plan, Subscription
from .services import SubscriptionService, add_month
from .tasks import expire_subscriptions

User = get_user_model()

PASSWORD = "Verstappen33!"
LOCAL_CACHE = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
MONO = {"MONOBANK_TOKEN": "mono_test", "BACKEND_URL": ""}
API = "https://api.monobank.ua"
KEY = ec.generate_private_key(ec.SECP256R1())
OTHER_KEY = ec.generate_private_key(ec.SECP256R1())
PUBKEY = base64.b64encode(
    KEY.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)
).decode()
KYIV = dt_timezone(timedelta(hours=2))


def reply(code=200, **body):
    response = mock.Mock(status_code=code, content=json.dumps(body).encode() if body else b"")
    response.json.return_value = body
    return response


def stamp(moment):
    return int(moment.timestamp())


def iso(moment):
    return moment.isoformat(timespec="seconds")


def charge(moment, status="success"):
    return {"amount": 299, "status": status, "ccy": 840, "chargedAt": iso(moment.astimezone(KYIV))}


class FakeMono:
    def __init__(self):
        self.calls = []
        self.headers = []
        self.created = 0
        self.remote = {}
        self.charges = {}
        self.down = False

    def __call__(self, method, url, headers=None, json=None, params=None, timeout=None):
        path = url.removeprefix(API)
        self.calls.append((method, path, json if method == "POST" else params))
        self.headers.append(headers)
        if self.down:
            raise requests.ConnectionError("down")
        if path == "/api/merchant/pubkey":
            return reply(key=PUBKEY)
        if path == "/api/merchant/subscription/create":
            self.created += 1
            name = f"sub{self.created}"
            return reply(subscriptionId=name, pageUrl=f"https://pay.monobank.ua/subscription/{name}")
        if path == "/api/merchant/subscription/status":
            name = params["subscriptionId"]
            remote = self.remote.get(name, {"status": "active", "summary": {"totalPaid": 0, "totalFailed": 0}})
            return reply(subscriptionId=name, amount=299, ccy=840, interval="1m", **remote)
        if path == "/api/merchant/subscription/payments":
            return reply(payments=self.charges.get(params["subscriptionId"], []))
        if path == "/api/merchant/subscription/edit":
            return reply()
        return reply(404, errCode="NOT_FOUND", errText="Not found")

    def made(self, method, path):
        return [call for call in self.calls if call[:2] == (method, path)]

    def status(self, name, next_charge=None, paid=1, failed=0, active=True):
        remote = {"status": "active" if active else "cancelled", "summary": {"totalPaid": paid, "totalFailed": failed}}
        if next_charge:
            remote["nextChargeDate"] = iso(next_charge)
        self.remote[name] = remote


def signed(event, key=KEY):
    payload = json.dumps(event).encode()
    return payload, base64.b64encode(key.sign(payload, ec.ECDSA(hashes.SHA256()))).decode()


class PlanSeedTests(TestCase):
    def test_premium_plan_seeded(self):
        plan = Plan.objects.get(code="premium_monthly")
        self.assertEqual((plan.price_cents, plan.currency), (299, 840))


class PremiumTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(email="fan@example.com", password="pass12345")
        self.plan = Plan.objects.get(code="premium_monthly")

    def subscribe(self, status, days):
        return Subscription.objects.create(
            user=self.user,
            plan=self.plan,
            status=status,
            next_charge_at=timezone.now() + timedelta(days=days),
        )

    def test_free_by_default(self):
        self.assertFalse(self.user.is_premium())

    def test_active_subscription(self):
        subscription = self.subscribe(Subscription.Status.ACTIVE, 30)
        self.assertTrue(subscription.is_active())
        self.assertTrue(self.user.is_premium())

    def test_cancelled_keeps_premium_until_paid_period_ends(self):
        self.subscribe(Subscription.Status.CANCELLED, 5)
        self.assertTrue(self.user.is_premium())

    def test_paid_period_over(self):
        subscription = self.subscribe(Subscription.Status.ACTIVE, -1)
        self.assertFalse(subscription.is_active())
        self.assertFalse(self.user.is_premium())

    def test_past_due_is_not_premium(self):
        self.subscribe(Subscription.Status.PAST_DUE, 3)
        self.assertFalse(self.user.is_premium())


class AddMonthTests(TestCase):
    def test_regular_day(self):
        moment = datetime(2026, 12, 14, 19, 20, tzinfo=dt_timezone.utc)
        self.assertEqual(add_month(moment), datetime(2027, 1, 14, 19, 20, tzinfo=dt_timezone.utc))

    def test_end_of_month(self):
        moment = datetime(2027, 1, 31, 8, 0, tzinfo=dt_timezone.utc)
        self.assertEqual(add_month(moment).date().isoformat(), "2027-02-28")


@override_settings(CACHES=LOCAL_CACHE, FRONTEND_URL="https://apexpulse.test", **MONO)
class BillingTestCase(APITestCase):
    def setUp(self):
        cache.clear()
        self.mono = FakeMono()
        patcher = mock.patch("billing.providers.requests.request", side_effect=self.mono)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.plan = Plan.objects.get(code="premium_monthly")
        self.user = User.objects.create_user(email="max@example.com", password=PASSWORD)
        response = self.client.post("/api/auth/token/", {"email": self.user.email, "password": PASSWORD})
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")
        self.now = timezone.now()

    def checkout(self):
        response = self.client.post("/api/billing/checkout/", {}, format="json")
        self.assertEqual(response.status_code, 201)
        return response.data["order_id"]

    def webhook(self, event, key=KEY):
        payload, signature = signed(event, key)
        return self.client.post(
            "/api/billing/webhook/monobank/", payload, content_type="application/json", HTTP_X_SIGN=signature
        )

    def pay(self, order_id, next_charge=None):
        name = Payment.objects.get(order_id=order_id).checkout_id
        self.mono.status(name, next_charge or self.now + timedelta(days=30))
        response = self.webhook({"subscriptionId": name})
        self.assertEqual(response.status_code, 200)
        return Subscription.objects.filter(order_id=order_id).first()

    def premium(self, days=20, status=Subscription.Status.ACTIVE, mono_id="old"):
        return Subscription.objects.create(
            user=self.user,
            plan=self.plan,
            status=status,
            order_id="apx-old",
            mono_id=mono_id,
            next_charge_at=timezone.now() + timedelta(days=days),
        )


class PlansTests(BillingTestCase):
    def test_guest_sees_plans(self):
        self.client.credentials()
        response = self.client.get("/api/plans/")
        self.assertEqual(response.status_code, 200)
        plan = {"code": "premium_monthly", "name": "Premium", "price_cents": 299, "currency": "USD", "interval": "month"}
        self.assertEqual(response.data, [plan])


class CheckoutTests(BillingTestCase):
    def test_guest(self):
        self.client.credentials()
        self.assertEqual(self.client.post("/api/billing/checkout/").status_code, 401)

    def test_checkout_link(self):
        response = self.client.post("/api/billing/checkout/", {"plan": "premium_monthly"}, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["checkout"], {"url": "https://pay.monobank.ua/subscription/sub1"})
        sent = self.mono.made("POST", "/api/merchant/subscription/create")[0][2]
        self.assertEqual((sent["amount"], sent["ccy"], sent["interval"]), (299, 840, "1m"))
        order_id = response.data["order_id"]
        self.assertEqual(sent["redirectUrl"], f"https://apexpulse.test/billing/return?order={order_id}")
        self.assertNotIn("webHookUrls", sent)
        self.assertEqual(self.mono.headers[0], {"X-Token": "mono_test"})
        payment = Payment.objects.get()
        self.assertEqual((payment.user, payment.status, payment.amount_cents), (self.user, "CREATED", 299))
        self.assertEqual(payment.checkout_id, "sub1")
        self.assertFalse(self.user.is_premium())

    @override_settings(BACKEND_URL="https://apex.example/")
    def test_webhook_url_when_backend_is_public(self):
        self.checkout()
        sent = self.mono.made("POST", "/api/merchant/subscription/create")[0][2]
        url = "https://apex.example/api/billing/webhook/monobank/"
        self.assertEqual(sent["webHookUrls"], {"chargeUrl": url, "statusUrl": url})

    def test_unknown_plan(self):
        response = self.client.post("/api/billing/checkout/", {"plan": "gold"}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_already_premium(self):
        self.premium()
        response = self.client.post("/api/billing/checkout/")
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.data["code"], "already_premium")

    def test_cancelled_premium_can_subscribe_again(self):
        self.premium(status=Subscription.Status.CANCELLED)
        self.assertEqual(self.client.post("/api/billing/checkout/").status_code, 201)

    @override_settings(MONOBANK_TOKEN="")
    def test_no_token(self):
        response = self.client.post("/api/billing/checkout/")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data["code"], "payment_unavailable")
        self.assertFalse(Payment.objects.exists())

    def test_monobank_down(self):
        self.mono.down = True
        with self.assertLogs("billing.services", level="WARNING"):
            response = self.client.post("/api/billing/checkout/")
        self.assertEqual(response.status_code, 503)
        self.assertFalse(Payment.objects.exists())


class WebhookTests(BillingTestCase):
    def test_paid_subscription_makes_premium(self):
        order_id = self.checkout()
        next_charge = self.now + timedelta(days=30)
        subscription = self.pay(order_id, next_charge)
        self.assertTrue(self.user.is_premium())
        self.assertEqual((subscription.status, subscription.mono_id), ("ACTIVE", "sub1"))
        self.assertEqual(subscription.order_id, order_id)
        self.assertEqual(stamp(subscription.next_charge_at), stamp(next_charge))
        payment = Payment.objects.get()
        self.assertEqual((payment.status, payment.subscription), ("SUCCESS", subscription))
        self.assertIsNotNone(payment.paid_at)

    def test_wrong_signature(self):
        order_id = self.checkout()
        self.mono.status("sub1", self.now + timedelta(days=30))
        response = self.webhook({"subscriptionId": "sub1"}, key=OTHER_KEY)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data["code"], "invalid_signature")
        self.assertEqual(Payment.objects.get(order_id=order_id).status, "CREATED")

    def test_no_signature(self):
        response = self.client.post("/api/billing/webhook/monobank/", {"subscriptionId": "sub1"}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.mono.calls, [])

    def test_key_is_fetched_again_at_most_once_an_hour(self):
        self.webhook({"subscriptionId": "sub1"}, key=OTHER_KEY)
        self.webhook({"subscriptionId": "sub1"}, key=OTHER_KEY)
        self.assertEqual(len(self.mono.made("GET", "/api/merchant/pubkey")), 2)

    def test_key_is_cached(self):
        self.webhook({"subscriptionId": "other"})
        self.webhook({"subscriptionId": "other"})
        self.assertEqual(len(self.mono.made("GET", "/api/merchant/pubkey")), 1)

    def test_repeated_event(self):
        order_id = self.checkout()
        self.pay(order_id)
        self.pay(order_id)
        self.assertEqual(Payment.objects.count(), 1)
        self.assertEqual(Subscription.objects.count(), 1)

    def test_unknown_subscription(self):
        self.assertEqual(self.webhook({"subscriptionId": "other"}).status_code, 200)
        self.assertFalse(Subscription.objects.exists())
        self.assertEqual(self.mono.made("GET", "/api/merchant/subscription/status"), [])

    def test_event_without_subscription(self):
        self.assertEqual(self.webhook({"invoiceId": "inv1", "status": "success"}).status_code, 200)
        self.assertEqual(self.mono.made("GET", "/api/merchant/subscription/status"), [])

    def test_not_paid_yet(self):
        order_id = self.checkout()
        self.webhook({"subscriptionId": "sub1"})
        self.assertEqual(Payment.objects.get(order_id=order_id).status, "CREATED")
        self.assertFalse(self.user.is_premium())

    def test_failed_then_paid(self):
        order_id = self.checkout()
        self.mono.status("sub1", paid=0, failed=1)
        self.webhook({"subscriptionId": "sub1"})
        self.assertEqual(Payment.objects.get(order_id=order_id).status, "FAILURE")
        self.assertFalse(self.user.is_premium())
        self.pay(order_id)
        self.assertEqual(Payment.objects.get(order_id=order_id).status, "SUCCESS")
        self.assertTrue(self.user.is_premium())

    def test_new_subscription_closes_cancelled_one(self):
        old = self.premium(status=Subscription.Status.CANCELLED)
        order_id = self.checkout()
        self.pay(order_id)
        old.refresh_from_db()
        self.assertEqual(old.status, "EXPIRED")
        self.assertEqual(self.user.subscriptions.get(status="ACTIVE").order_id, order_id)

    def test_renewal(self):
        renewal_at = self.now + timedelta(days=30)
        subscription = self.pay(self.checkout(), renewal_at)
        self.mono.status("sub1", self.now + timedelta(days=61))
        self.mono.charges["sub1"] = [charge(self.now), charge(renewal_at)]
        self.webhook({"subscriptionId": "sub1"})
        subscription.refresh_from_db()
        self.assertEqual(stamp(subscription.next_charge_at), stamp(self.now + timedelta(days=61)))
        renewal = Payment.objects.get(payment_id=f"sub1-{stamp(renewal_at)}")
        self.assertEqual((renewal.status, renewal.amount_cents, renewal.subscription), ("SUCCESS", 299, subscription))
        self.assertEqual(Payment.objects.count(), 2)

    def test_repeated_renewal(self):
        renewal_at = self.now + timedelta(days=30)
        self.pay(self.checkout(), renewal_at)
        self.mono.status("sub1", self.now + timedelta(days=61))
        self.mono.charges["sub1"] = [charge(renewal_at)]
        self.webhook({"subscriptionId": "sub1"})
        self.webhook({"subscriptionId": "sub1"})
        self.assertEqual(Payment.objects.filter(payment_id=f"sub1-{stamp(renewal_at)}").count(), 1)

    def test_failed_renewal(self):
        renewal_at = self.now + timedelta(days=30)
        subscription = self.pay(self.checkout(), renewal_at)
        self.mono.charges["sub1"] = [charge(renewal_at, "failed")]
        self.webhook({"subscriptionId": "sub1"})
        subscription.refresh_from_db()
        self.assertEqual(subscription.status, "PAST_DUE")
        self.assertEqual(Payment.objects.get(payment_id=f"sub1-{stamp(renewal_at)}").status, "FAILURE")
        self.assertFalse(self.user.is_premium())

    def test_paid_after_failure(self):
        renewal_at = self.now + timedelta(days=30)
        subscription = self.pay(self.checkout(), renewal_at)
        self.mono.charges["sub1"] = [charge(renewal_at, "failed")]
        self.webhook({"subscriptionId": "sub1"})
        Subscription.objects.filter(pk=subscription.pk).update(next_charge_at=self.now + timedelta(hours=1))
        retry_at = self.now + timedelta(hours=2)
        self.mono.status("sub1", self.now + timedelta(days=31))
        self.mono.charges["sub1"] = [charge(retry_at)]
        self.webhook({"subscriptionId": "sub1"})
        subscription.refresh_from_db()
        self.assertEqual(subscription.status, "ACTIVE")
        self.assertEqual(Payment.objects.get(payment_id=f"sub1-{stamp(retry_at)}").status, "SUCCESS")
        self.assertTrue(self.user.is_premium())

    def test_cancelled_in_monobank(self):
        subscription = self.pay(self.checkout())
        self.mono.status("sub1", active=False)
        self.webhook({"subscriptionId": "sub1"})
        subscription.refresh_from_db()
        self.assertEqual(subscription.status, "CANCELLED")
        self.assertIsNotNone(subscription.cancelled_at)
        self.assertTrue(self.user.is_premium())

    def test_cancelled_in_monobank_after_failed_payment(self):
        subscription = self.pay(self.checkout())
        Subscription.objects.filter(pk=subscription.pk).update(status=Subscription.Status.PAST_DUE)
        self.mono.status("sub1", active=False)
        self.webhook({"subscriptionId": "sub1"})
        subscription.refresh_from_db()
        self.assertEqual(subscription.status, "EXPIRED")

    def test_paid_after_account_was_deleted(self):
        order_id = self.checkout()
        self.user.delete()
        self.client.credentials()
        self.pay(order_id)
        cancelled = self.mono.made("POST", "/api/merchant/subscription/edit")
        self.assertEqual([call[2] for call in cancelled], [{"subscriptionId": "sub1", "action": "cancel"}])
        self.assertFalse(Subscription.objects.exists())


class SubscriptionApiTests(BillingTestCase):
    def test_free(self):
        response = self.client.get("/api/billing/subscription/")
        self.assertEqual(response.data, {"is_premium": False, "subscription": None})

    def test_premium(self):
        self.premium()
        response = self.client.get("/api/billing/subscription/")
        self.assertTrue(response.data["is_premium"])
        self.assertEqual(response.data["subscription"]["status"], "ACTIVE")
        self.assertEqual(response.data["subscription"]["plan"]["price_cents"], 299)

    def test_free_cannot_cancel(self):
        response = self.client.post("/api/billing/subscription/cancel/")
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.data["code"], "premium_required")

    def test_cancel(self):
        subscription = self.premium()
        response = self.client.post("/api/billing/subscription/cancel/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["status"], "CANCELLED")
        subscription.refresh_from_db()
        self.assertIsNotNone(subscription.cancelled_at)
        self.assertTrue(self.user.is_premium())
        sent = self.mono.made("POST", "/api/merchant/subscription/edit")[0][2]
        self.assertEqual(sent, {"subscriptionId": "old", "action": "cancel"})

    def test_cancel_twice(self):
        self.premium(status=Subscription.Status.CANCELLED)
        response = self.client.post("/api/billing/subscription/cancel/")
        self.assertEqual(response.data["status"], "CANCELLED")
        self.assertEqual(self.mono.calls, [])

    def test_cancel_when_monobank_fails(self):
        subscription = self.premium()
        self.mono.down = True
        response = self.client.post("/api/billing/subscription/cancel/")
        self.assertEqual(response.status_code, 503)
        subscription.refresh_from_db()
        self.assertEqual(subscription.status, "ACTIVE")

    def test_payment_history(self):
        self.pay(self.checkout())
        Payment.objects.create(user=self.user, plan=self.plan, order_id="apx-open", amount_cents=299)
        other = User.objects.create_user(email="lando@example.com", password=PASSWORD)
        Payment.objects.create(user=other, plan=self.plan, order_id="apx-x", amount_cents=299, status="SUCCESS")
        response = self.client.get("/api/billing/payments/")
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]["status"], "SUCCESS")
        self.assertEqual(response.data[0]["currency"], "USD")


class StatusCheckTests(BillingTestCase):
    def check(self, order_id):
        return self.client.post("/api/billing/payments/check/", {"order_id": order_id}, format="json")

    def status_calls(self):
        return self.mono.made("GET", "/api/merchant/subscription/status")

    def test_paid_without_webhook(self):
        order_id = self.checkout()
        next_charge = self.now + timedelta(days=31)
        self.mono.status("sub1", next_charge)
        response = self.check(order_id)
        self.assertEqual(response.data["status"], "SUCCESS")
        self.assertTrue(self.user.is_premium())
        self.assertEqual(stamp(self.user.subscriptions.get().next_charge_at), stamp(next_charge))
        self.assertEqual(self.status_calls()[0][2], {"subscriptionId": "sub1"})

    def test_not_paid_yet(self):
        order_id = self.checkout()
        response = self.check(order_id)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["status"], "CREATED")
        self.assertFalse(self.user.is_premium())

    def test_declined_card(self):
        order_id = self.checkout()
        self.mono.status("sub1", paid=0, failed=1)
        self.assertEqual(self.check(order_id).data["status"], "FAILURE")

    def test_monobank_is_asked_once_in_a_while(self):
        order_id = self.checkout()
        self.check(order_id)
        self.check(order_id)
        self.assertEqual(len(self.status_calls()), 1)

    def test_paid_order_is_not_checked(self):
        order_id = self.checkout()
        self.pay(order_id)
        self.assertEqual(self.check(order_id).data["status"], "SUCCESS")
        self.assertEqual(len(self.status_calls()), 1)

    def test_someone_elses_order(self):
        other = User.objects.create_user(email="lando@example.com", password=PASSWORD)
        Payment.objects.create(user=other, plan=self.plan, order_id="apx-x", amount_cents=299, checkout_id="subx")
        self.assertEqual(self.check("apx-x").status_code, 404)


@override_settings(CACHES=LOCAL_CACHE, **MONO)
class ExpireTests(TestCase):
    def setUp(self):
        self.mono = FakeMono()
        patcher = mock.patch("billing.providers.requests.request", side_effect=self.mono)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.user = User.objects.create_user(email="fan@example.com", password="pass12345")
        self.plan = Plan.objects.get(code="premium_monthly")
        self.now = timezone.now()

    def subscription(self, status, hours, mono_id=""):
        return Subscription.objects.create(
            user=self.user,
            plan=self.plan,
            status=status,
            order_id=f"apx-{status}-{hours}",
            mono_id=mono_id,
            next_charge_at=self.now + timedelta(hours=hours),
        )

    def test_task_says_what_it_did(self):
        self.subscription(Subscription.Status.ACTIVE, -30)
        self.assertEqual(expire_subscriptions(), "past due 1, expired 0")

    def test_statuses(self):
        waiting = self.subscription(Subscription.Status.ACTIVE, -12)
        overdue = self.subscription(Subscription.Status.ACTIVE, -30)
        failing = self.subscription(Subscription.Status.PAST_DUE, -24 * 4)
        ended = self.subscription(Subscription.Status.CANCELLED, -1)
        result = SubscriptionService().expire_overdue(self.now)
        self.assertEqual(result, {"past_due": 1, "expired": 2})
        statuses = {s.pk: s.status for s in Subscription.objects.all()}
        self.assertEqual(statuses[waiting.pk], "ACTIVE")
        self.assertEqual(statuses[overdue.pk], "PAST_DUE")
        self.assertEqual(statuses[failing.pk], "EXPIRED")
        self.assertEqual(statuses[ended.pk], "EXPIRED")
        self.assertEqual(self.mono.calls, [])

    def test_renewal_found_without_webhook(self):
        subscription = self.subscription(Subscription.Status.ACTIVE, -30, mono_id="sub_r")
        charged_at = self.now - timedelta(hours=29)
        self.mono.status("sub_r", self.now + timedelta(days=29))
        self.mono.charges["sub_r"] = [charge(charged_at)]
        result = SubscriptionService().expire_overdue(self.now)
        self.assertEqual(result["past_due"], 0)
        subscription.refresh_from_db()
        self.assertEqual(subscription.status, "ACTIVE")
        self.assertEqual(stamp(subscription.next_charge_at), stamp(self.now + timedelta(days=29)))
        self.assertEqual(Payment.objects.get(payment_id=f"sub_r-{stamp(charged_at)}").status, "SUCCESS")

    def test_charges_are_asked_from_the_due_date(self):
        self.subscription(Subscription.Status.ACTIVE, -30, mono_id="sub_d")
        SubscriptionService().expire_overdue(self.now)
        since = self.mono.made("GET", "/api/merchant/subscription/payments")[0][2]["dateFrom"]
        self.assertEqual(stamp(datetime.fromisoformat(since)), stamp(self.now - timedelta(hours=54)))

    def test_unpaid_goes_past_due(self):
        subscription = self.subscription(Subscription.Status.ACTIVE, -30, mono_id="sub_u")
        result = SubscriptionService().expire_overdue(self.now)
        self.assertEqual(result["past_due"], 1)
        subscription.refresh_from_db()
        self.assertEqual(subscription.status, "PAST_DUE")

    def test_failing_subscription_is_stopped_in_monobank(self):
        self.subscription(Subscription.Status.PAST_DUE, -24 * 4, mono_id="sub_f")
        SubscriptionService().expire_overdue(self.now)
        cancelled = self.mono.made("POST", "/api/merchant/subscription/edit")
        self.assertEqual([call[2] for call in cancelled], [{"subscriptionId": "sub_f", "action": "cancel"}])

    def test_monobank_down_does_not_break_expiry(self):
        self.subscription(Subscription.Status.ACTIVE, -30, mono_id="sub_x")
        self.mono.down = True
        result = SubscriptionService().expire_overdue(self.now)
        self.assertEqual(result["past_due"], 1)

    def test_old_checkout_expires(self):
        payment = Payment.objects.create(user=self.user, plan=self.plan, order_id="apx-1", amount_cents=299)
        Payment.objects.filter(pk=payment.pk).update(created_at=self.now - timedelta(days=2))
        SubscriptionService().expire_overdue(self.now)
        payment.refresh_from_db()
        self.assertEqual(payment.status, "EXPIRED")

    def test_expired_premium_keeps_favorites(self):
        FavoriteSeries.objects.create(user=self.user, series=Series.objects.get(code="f1"))
        self.subscription(Subscription.Status.CANCELLED, -1)
        SubscriptionService().expire_overdue(self.now)
        self.assertFalse(self.user.is_premium())
        self.assertTrue(self.user.favorite_series.exists())


@override_settings(CACHES=LOCAL_CACHE, **MONO)
class AccountDeletionTests(APITestCase):
    def setUp(self):
        self.mono = FakeMono()
        patcher = mock.patch("billing.providers.requests.request", side_effect=self.mono)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.user = User.objects.create_user(email="max@example.com", password=PASSWORD)
        self.subscription = Subscription.objects.create(
            user=self.user,
            plan=Plan.objects.get(code="premium_monthly"),
            order_id="apx-1",
            mono_id="sub1",
            next_charge_at=timezone.now() + timedelta(days=10),
        )
        response = self.client.post("/api/auth/token/", {"email": self.user.email, "password": PASSWORD})
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")

    def test_delete_stops_subscription_and_keeps_payments(self):
        Payment.objects.create(
            user=self.user,
            subscription=self.subscription,
            plan=self.subscription.plan,
            order_id="apx-1",
            amount_cents=299,
            status="SUCCESS",
        )
        self.assertEqual(self.client.delete("/api/me/", {"password": PASSWORD}).status_code, 204)
        cancelled = self.mono.made("POST", "/api/merchant/subscription/edit")
        self.assertEqual([call[2] for call in cancelled], [{"subscriptionId": "sub1", "action": "cancel"}])
        self.assertIsNone(Payment.objects.get().user)
        self.assertFalse(Subscription.objects.exists())

    def test_delete_when_monobank_is_down(self):
        self.mono.down = True
        with self.assertLogs("billing.services", level="WARNING"):
            self.assertEqual(self.client.delete("/api/me/", {"password": PASSWORD}).status_code, 204)
        self.assertFalse(User.objects.filter(pk=self.user.pk).exists())
