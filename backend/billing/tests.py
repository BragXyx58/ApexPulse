import hashlib
import hmac
import json
import time
from datetime import datetime, timedelta
from datetime import timezone as dt_timezone
from unittest import mock

import requests
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import FavoriteSeries
from schedule.models import Series

from .models import Payment, Plan, Subscription
from .services import SubscriptionService, add_month

User = get_user_model()

PASSWORD = "Verstappen33!"
WEBHOOK_SECRET = "whsec_test"
LOCAL_CACHE = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
STRIPE = {"STRIPE_SECRET_KEY": "sk_test_apexpulse", "STRIPE_WEBHOOK_SECRET": WEBHOOK_SECRET}


def reply(code=200, **body):
    response = mock.Mock(status_code=code)
    response.json.return_value = body
    return response


def stamp(moment):
    return int(moment.timestamp())


class FakeStripe:
    def __init__(self):
        self.calls = []
        self.sessions = 0
        self.session = {"status": "open", "payment_status": "unpaid"}
        self.remote = {"status": "active"}
        self.down = False

    def __call__(self, method, url, auth=None, params=None, data=None, timeout=None):
        path = url.removeprefix("https://api.stripe.com/v1")
        self.calls.append((method, path, params if method == "GET" else data))
        if self.down:
            raise requests.ConnectionError("down")
        if method == "POST" and path == "/checkout/sessions":
            self.sessions += 1
            name = f"cs_test_{self.sessions}"
            return reply(id=name, url=f"https://checkout.stripe.com/c/pay/{name}")
        if path.startswith("/checkout/sessions/"):
            return reply(id=path.rsplit("/", 1)[1], **self.session)
        if path.startswith("/subscriptions/"):
            subscription = path.rsplit("/", 1)[1]
            if method == "DELETE":
                return reply(id=subscription, status="canceled", cancel_at_period_end=False)
            if method == "POST":
                return reply(id=subscription, status="active", cancel_at_period_end=True)
            return reply(id=subscription, **self.remote)
        return reply(404, error={"message": "No such object"})

    def made(self, method, path):
        return [call for call in self.calls if call[:2] == (method, path)]


def signed(event, secret=WEBHOOK_SECRET, when=None):
    payload = json.dumps(event).encode()
    moment = str(when or int(time.time()))
    signature = hmac.new(secret.encode(), f"{moment}.".encode() + payload, hashlib.sha256).hexdigest()
    return payload, f"t={moment},v1={signature}"


def invoice(subscription, number, paid=True, reason="subscription_cycle", end=None, legacy=False):
    item = {
        "id": f"in_{number}",
        "billing_reason": reason,
        "amount_paid": 299 if paid else 0,
        "amount_due": 299,
        "lines": {"data": [{"period": {"end": end}}]} if end else {"data": []},
    }
    if legacy:
        item["subscription"] = subscription
    else:
        item["parent"] = {"subscription_details": {"subscription": subscription}}
    return {"type": "invoice.paid" if paid else "invoice.payment_failed", "data": {"object": item}}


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


@override_settings(CACHES=LOCAL_CACHE, FRONTEND_URL="https://apexpulse.test", **STRIPE)
class BillingTestCase(APITestCase):
    def setUp(self):
        cache.clear()
        self.stripe = FakeStripe()
        patcher = mock.patch("billing.providers.requests.request", side_effect=self.stripe)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.plan = Plan.objects.get(code="premium_monthly")
        self.user = User.objects.create_user(email="max@example.com", password=PASSWORD)
        response = self.client.post("/api/auth/token/", {"email": self.user.email, "password": PASSWORD})
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")

    def checkout(self):
        response = self.client.post("/api/billing/checkout/", {}, format="json")
        self.assertEqual(response.status_code, 201)
        return response.data["order_id"]

    def webhook(self, event, **kwargs):
        payload, signature = signed(event, **kwargs)
        return self.client.post(
            "/api/billing/webhook/stripe/", payload, content_type="application/json", HTTP_STRIPE_SIGNATURE=signature
        )

    def completed(self, order_id, subscription="sub_1", invoice_id="in_1", payment_status="paid"):
        checkout_id = Payment.objects.get(order_id=order_id).checkout_id
        session = {
            "id": checkout_id,
            "payment_status": payment_status,
            "subscription": subscription,
            "invoice": invoice_id,
            "client_reference_id": order_id,
        }
        response = self.webhook({"type": "checkout.session.completed", "data": {"object": session}})
        self.assertEqual(response.status_code, 200)
        return Subscription.objects.filter(order_id=order_id).first()

    def premium(self, days=20, status=Subscription.Status.ACTIVE, stripe_id="sub_old"):
        return Subscription.objects.create(
            user=self.user,
            plan=self.plan,
            status=status,
            order_id="apx-old",
            stripe_id=stripe_id,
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

    def test_checkout_session(self):
        response = self.client.post("/api/billing/checkout/", {"plan": "premium_monthly"}, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["checkout"], {"url": "https://checkout.stripe.com/c/pay/cs_test_1"})
        sent = self.stripe.made("POST", "/checkout/sessions")[0][2]
        self.assertEqual(sent["mode"], "subscription")
        self.assertEqual(sent["line_items[0][price_data][unit_amount]"], 299)
        self.assertEqual(sent["line_items[0][price_data][currency]"], "usd")
        self.assertEqual(sent["line_items[0][price_data][recurring][interval]"], "month")
        self.assertEqual(sent["client_reference_id"], response.data["order_id"])
        self.assertEqual(sent["customer_email"], "max@example.com")
        self.assertTrue(sent["success_url"].startswith("https://apexpulse.test/billing/return?order=apx-"))
        payment = Payment.objects.get()
        self.assertEqual((payment.user, payment.status, payment.amount_cents), (self.user, "CREATED", 299))
        self.assertEqual(payment.checkout_id, "cs_test_1")
        self.assertFalse(self.user.is_premium())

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

    @override_settings(STRIPE_SECRET_KEY="")
    def test_no_keys(self):
        response = self.client.post("/api/billing/checkout/")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data["code"], "payment_unavailable")
        self.assertFalse(Payment.objects.exists())

    def test_stripe_down(self):
        self.stripe.down = True
        with self.assertLogs("billing.services", level="WARNING"):
            response = self.client.post("/api/billing/checkout/")
        self.assertEqual(response.status_code, 503)
        self.assertFalse(Payment.objects.exists())


class WebhookTests(BillingTestCase):
    def test_paid_checkout_makes_premium(self):
        order_id = self.checkout()
        subscription = self.completed(order_id)
        self.assertTrue(self.user.is_premium())
        self.assertEqual((subscription.status, subscription.stripe_id), ("ACTIVE", "sub_1"))
        self.assertEqual(subscription.order_id, order_id)
        self.assertEqual(subscription.next_charge_at, add_month(subscription.started_at))
        payment = Payment.objects.get()
        self.assertEqual((payment.status, payment.payment_id, payment.subscription), ("SUCCESS", "in_1", subscription))
        self.assertIsNotNone(payment.paid_at)

    def test_wrong_signature(self):
        order_id = self.checkout()
        session = {"id": "cs_test_1", "payment_status": "paid", "subscription": "sub_1"}
        response = self.webhook({"type": "checkout.session.completed", "data": {"object": session}}, secret="whsec_x")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data["code"], "invalid_signature")
        self.assertEqual(Payment.objects.get(order_id=order_id).status, "CREATED")

    def test_old_signature(self):
        self.checkout()
        session = {"id": "cs_test_1", "payment_status": "paid", "subscription": "sub_1"}
        event = {"type": "checkout.session.completed", "data": {"object": session}}
        response = self.webhook(event, when=int(time.time()) - 3600)
        self.assertEqual(response.status_code, 400)
        self.assertFalse(self.user.is_premium())

    def test_repeated_event(self):
        order_id = self.checkout()
        self.completed(order_id)
        self.completed(order_id)
        self.assertEqual(Payment.objects.count(), 1)
        self.assertEqual(Subscription.objects.count(), 1)

    def test_unknown_session(self):
        event = {"type": "checkout.session.completed", "data": {"object": {"id": "cs_other", "payment_status": "paid"}}}
        self.assertEqual(self.webhook(event).status_code, 200)
        self.assertFalse(Subscription.objects.exists())

    def test_unpaid_session(self):
        order_id = self.checkout()
        self.completed(order_id, payment_status="unpaid")
        self.assertEqual(Payment.objects.get().status, "CREATED")
        self.assertFalse(self.user.is_premium())

    def test_new_subscription_closes_cancelled_one(self):
        old = self.premium(status=Subscription.Status.CANCELLED)
        order_id = self.checkout()
        self.completed(order_id)
        old.refresh_from_db()
        self.assertEqual(old.status, "EXPIRED")
        self.assertEqual(self.user.subscriptions.get(status="ACTIVE").order_id, order_id)

    def test_renewal(self):
        subscription = self.completed(self.checkout())
        end = timezone.now() + timedelta(days=61)
        self.webhook(invoice("sub_1", 2, end=stamp(end)))
        subscription.refresh_from_db()
        self.assertEqual(stamp(subscription.next_charge_at), stamp(end))
        renewal = Payment.objects.get(payment_id="in_2")
        self.assertEqual((renewal.status, renewal.amount_cents, renewal.subscription), ("SUCCESS", 299, subscription))

    def test_repeated_renewal(self):
        self.completed(self.checkout())
        event = invoice("sub_1", 2, end=stamp(timezone.now() + timedelta(days=61)))
        self.webhook(event)
        self.webhook(event)
        self.assertEqual(Payment.objects.filter(payment_id="in_2").count(), 1)

    def test_first_invoice_is_left_to_checkout(self):
        self.completed(self.checkout())
        self.webhook(invoice("sub_1", 1, reason="subscription_create"))
        self.assertEqual(Payment.objects.count(), 1)

    def test_failed_renewal(self):
        subscription = self.completed(self.checkout())
        self.webhook(invoice("sub_1", 3, paid=False, legacy=True))
        subscription.refresh_from_db()
        self.assertEqual(subscription.status, "PAST_DUE")
        self.assertEqual(Payment.objects.get(payment_id="in_3").status, "FAILURE")
        self.assertFalse(self.user.is_premium())

    def test_paid_after_failure(self):
        subscription = self.completed(self.checkout())
        self.webhook(invoice("sub_1", 3, paid=False))
        self.webhook(invoice("sub_1", 3, end=stamp(timezone.now() + timedelta(days=30))))
        subscription.refresh_from_db()
        self.assertEqual(subscription.status, "ACTIVE")
        self.assertEqual(Payment.objects.get(payment_id="in_3").status, "SUCCESS")
        self.assertTrue(self.user.is_premium())

    def test_cancelled_in_stripe(self):
        subscription = self.completed(self.checkout())
        item = {"id": "sub_1", "status": "active", "cancel_at_period_end": True}
        self.webhook({"type": "customer.subscription.updated", "data": {"object": item}})
        subscription.refresh_from_db()
        self.assertEqual(subscription.status, "CANCELLED")
        self.assertIsNotNone(subscription.cancelled_at)
        self.assertTrue(self.user.is_premium())

    def test_deleted_in_stripe_after_failed_payment(self):
        subscription = self.completed(self.checkout())
        Subscription.objects.filter(pk=subscription.pk).update(status=Subscription.Status.PAST_DUE)
        self.webhook({"type": "customer.subscription.deleted", "data": {"object": {"id": "sub_1"}}})
        subscription.refresh_from_db()
        self.assertEqual(subscription.status, "EXPIRED")

    def test_paid_after_account_was_deleted(self):
        order_id = self.checkout()
        self.user.delete()
        self.client.credentials()
        self.completed(order_id)
        self.assertEqual(len(self.stripe.made("DELETE", "/subscriptions/sub_1")), 1)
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
        sent = self.stripe.made("POST", "/subscriptions/sub_old")[0][2]
        self.assertEqual(sent, {"cancel_at_period_end": "true"})

    def test_cancel_twice(self):
        self.premium(status=Subscription.Status.CANCELLED)
        response = self.client.post("/api/billing/subscription/cancel/")
        self.assertEqual(response.data["status"], "CANCELLED")
        self.assertEqual(self.stripe.calls, [])

    def test_cancel_when_stripe_fails(self):
        subscription = self.premium()
        self.stripe.down = True
        response = self.client.post("/api/billing/subscription/cancel/")
        self.assertEqual(response.status_code, 503)
        subscription.refresh_from_db()
        self.assertEqual(subscription.status, "ACTIVE")

    def test_payment_history(self):
        self.completed(self.checkout())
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

    def test_paid_without_webhook(self):
        order_id = self.checkout()
        end = timezone.now() + timedelta(days=31)
        subscription = {"id": "sub_1", "items": {"data": [{"current_period_end": stamp(end)}]}}
        self.stripe.session = {"status": "complete", "payment_status": "paid", "subscription": subscription}
        self.stripe.session["invoice"] = "in_1"
        response = self.check(order_id)
        self.assertEqual(response.data["status"], "SUCCESS")
        self.assertTrue(self.user.is_premium())
        self.assertEqual(stamp(self.user.subscriptions.get().next_charge_at), stamp(end))
        self.assertEqual(self.stripe.made("GET", "/checkout/sessions/cs_test_1")[0][2], {"expand[]": "subscription"})

    def test_not_paid_yet(self):
        order_id = self.checkout()
        response = self.check(order_id)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["status"], "CREATED")
        self.assertFalse(self.user.is_premium())

    def test_stripe_is_asked_once_in_a_while(self):
        order_id = self.checkout()
        self.check(order_id)
        self.check(order_id)
        self.assertEqual(len(self.stripe.made("GET", "/checkout/sessions/cs_test_1")), 1)

    def test_paid_order_is_not_checked(self):
        order_id = self.checkout()
        self.completed(order_id)
        self.assertEqual(self.check(order_id).data["status"], "SUCCESS")
        self.assertEqual(self.stripe.made("GET", "/checkout/sessions/cs_test_1"), [])

    def test_someone_elses_order(self):
        other = User.objects.create_user(email="lando@example.com", password=PASSWORD)
        Payment.objects.create(user=other, plan=self.plan, order_id="apx-x", amount_cents=299, checkout_id="cs_x")
        self.assertEqual(self.check("apx-x").status_code, 404)


@override_settings(CACHES=LOCAL_CACHE, **STRIPE)
class ExpireTests(TestCase):
    def setUp(self):
        self.stripe = FakeStripe()
        patcher = mock.patch("billing.providers.requests.request", side_effect=self.stripe)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.user = User.objects.create_user(email="fan@example.com", password="pass12345")
        self.plan = Plan.objects.get(code="premium_monthly")
        self.now = timezone.now()

    def subscription(self, status, hours, stripe_id=""):
        return Subscription.objects.create(
            user=self.user,
            plan=self.plan,
            status=status,
            order_id=f"apx-{status}-{hours}",
            stripe_id=stripe_id,
            next_charge_at=self.now + timedelta(hours=hours),
        )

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
        self.assertEqual(self.stripe.calls, [])

    def test_renewal_found_without_webhook(self):
        subscription = self.subscription(Subscription.Status.ACTIVE, -30, stripe_id="sub_r")
        end = self.now + timedelta(days=29)
        self.stripe.remote = {"status": "active", "current_period_end": stamp(end), "latest_invoice": "in_r"}
        result = SubscriptionService().expire_overdue(self.now)
        self.assertEqual(result["past_due"], 0)
        subscription.refresh_from_db()
        self.assertEqual((subscription.status, stamp(subscription.next_charge_at)), ("ACTIVE", stamp(end)))
        self.assertEqual(Payment.objects.get(payment_id="in_r").status, "SUCCESS")

    def test_unpaid_in_stripe_goes_past_due(self):
        subscription = self.subscription(Subscription.Status.ACTIVE, -30, stripe_id="sub_u")
        self.stripe.remote = {"status": "past_due", "current_period_end": stamp(self.now - timedelta(hours=30))}
        SubscriptionService().expire_overdue(self.now)
        subscription.refresh_from_db()
        self.assertEqual(subscription.status, "PAST_DUE")

    def test_failing_subscription_is_stopped_in_stripe(self):
        self.subscription(Subscription.Status.PAST_DUE, -24 * 4, stripe_id="sub_f")
        self.stripe.remote = {"status": "past_due"}
        SubscriptionService().expire_overdue(self.now)
        self.assertEqual(len(self.stripe.made("DELETE", "/subscriptions/sub_f")), 1)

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


@override_settings(CACHES=LOCAL_CACHE, **STRIPE)
class AccountDeletionTests(APITestCase):
    def setUp(self):
        self.stripe = FakeStripe()
        patcher = mock.patch("billing.providers.requests.request", side_effect=self.stripe)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.user = User.objects.create_user(email="max@example.com", password=PASSWORD)
        self.subscription = Subscription.objects.create(
            user=self.user,
            plan=Plan.objects.get(code="premium_monthly"),
            order_id="apx-1",
            stripe_id="sub_1",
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
        self.assertEqual(len(self.stripe.made("DELETE", "/subscriptions/sub_1")), 1)
        self.assertIsNone(Payment.objects.get().user)
        self.assertFalse(Subscription.objects.exists())

    def test_delete_when_stripe_is_down(self):
        self.stripe.down = True
        with self.assertLogs("billing.services", level="WARNING"):
            self.assertEqual(self.client.delete("/api/me/", {"password": PASSWORD}).status_code, 204)
        self.assertFalse(User.objects.filter(pk=self.user.pk).exists())
