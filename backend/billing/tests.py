import base64
import hashlib
import json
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
from .providers import LiqPayProvider
from .services import SubscriptionService, add_month

User = get_user_model()

PASSWORD = "Verstappen33!"
PUBLIC_KEY = "sandbox_test_public"
PRIVATE_KEY = "sandbox_test_private"
LOCAL_CACHE = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}


def callback(**fields):
    data = base64.b64encode(json.dumps(fields).encode()).decode()
    raw = f"{PRIVATE_KEY}{data}{PRIVATE_KEY}".encode()
    return {"data": data, "signature": base64.b64encode(hashlib.sha1(raw).digest()).decode()}


def liqpay_reply(result="ok", **fields):
    response = mock.Mock(status_code=200)
    response.json.return_value = {"result": result, **fields}
    return response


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


@override_settings(
    CACHES=LOCAL_CACHE,
    LIQPAY_PUBLIC_KEY=PUBLIC_KEY,
    LIQPAY_PRIVATE_KEY=PRIVATE_KEY,
    BACKEND_URL="https://api.apexpulse.test",
    FRONTEND_URL="https://apexpulse.test",
)
class BillingTestCase(APITestCase):
    def setUp(self):
        cache.clear()
        self.plan = Plan.objects.get(code="premium_monthly")
        self.user = User.objects.create_user(email="max@example.com", password=PASSWORD)
        response = self.client.post("/api/auth/token/", {"email": self.user.email, "password": PASSWORD})
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")

    def checkout(self):
        response = self.client.post("/api/billing/checkout/", {}, format="json")
        self.assertEqual(response.status_code, 201)
        return response.data["order_id"]

    def webhook(self, **fields):
        return self.client.post("/api/billing/webhook/liqpay/", callback(**fields))

    def subscribed(self, order_id, payment_id="2970934681"):
        response = self.webhook(
            action="subscribe",
            status="subscribed",
            order_id=order_id,
            payment_id=payment_id,
            amount=2.99,
            currency="USD",
            sender_card_mask2="424242*42",
        )
        self.assertEqual(response.status_code, 200)
        return self.user.subscriptions.get()

    def premium(self, days=20, status=Subscription.Status.ACTIVE):
        return Subscription.objects.create(
            user=self.user,
            plan=self.plan,
            status=status,
            order_id="apx-old",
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

    def test_checkout_form(self):
        response = self.client.post("/api/billing/checkout/", {"plan": "premium_monthly"}, format="json")
        self.assertEqual(response.status_code, 201)
        form = response.data["checkout"]
        self.assertEqual(form["url"], "https://www.liqpay.ua/api/3/checkout")
        self.assertTrue(LiqPayProvider().verify(form["data"], form["signature"]))
        sent = json.loads(base64.b64decode(form["data"]))
        self.assertEqual(sent["action"], "subscribe")
        self.assertEqual(sent["subscribe_periodicity"], "month")
        self.assertEqual((sent["amount"], sent["currency"]), (2.99, "USD"))
        self.assertEqual(sent["public_key"], PUBLIC_KEY)
        self.assertEqual(sent["order_id"], response.data["order_id"])
        self.assertEqual(sent["server_url"], "https://api.apexpulse.test/api/billing/webhook/liqpay/")
        self.assertTrue(sent["result_url"].startswith("https://apexpulse.test/billing/return?order=apx-"))
        payment = Payment.objects.get()
        self.assertEqual((payment.user, payment.status, payment.amount_cents), (self.user, "CREATED", 299))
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

    @override_settings(LIQPAY_PRIVATE_KEY="")
    def test_no_keys(self):
        response = self.client.post("/api/billing/checkout/")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data["code"], "payment_unavailable")
        self.assertFalse(Payment.objects.exists())


class WebhookTests(BillingTestCase):
    def test_subscribed_makes_premium(self):
        order_id = self.checkout()
        subscription = self.subscribed(order_id)
        self.assertTrue(self.user.is_premium())
        self.assertEqual((subscription.status, subscription.order_id), ("ACTIVE", order_id))
        self.assertEqual(subscription.next_charge_at, add_month(subscription.started_at))
        payment = Payment.objects.get()
        self.assertEqual((payment.status, payment.payment_id), ("SUCCESS", "2970934681"))
        self.assertEqual(payment.subscription, subscription)
        self.assertIsNotNone(payment.paid_at)
        self.assertNotIn("sender_card_mask2", payment.webhook_payload)

    def test_wrong_signature(self):
        order_id = self.checkout()
        body = callback(action="subscribe", status="subscribed", order_id=order_id, payment_id="1")
        body["signature"] = base64.b64encode(b"x" * 20).decode()
        response = self.client.post("/api/billing/webhook/liqpay/", body)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data["code"], "invalid_signature")
        self.assertFalse(self.user.is_premium())
        self.assertEqual(Payment.objects.get().status, "CREATED")

    def test_repeated_callback(self):
        order_id = self.checkout()
        self.subscribed(order_id)
        self.subscribed(order_id)
        self.assertEqual(Payment.objects.count(), 1)
        self.assertEqual(Subscription.objects.count(), 1)

    def test_unknown_order(self):
        response = self.webhook(action="pay", status="success", order_id="someone-else", payment_id="5")
        self.assertEqual(response.status_code, 200)
        self.assertFalse(Payment.objects.exists())

    def test_failed_first_payment(self):
        order_id = self.checkout()
        self.webhook(action="subscribe", status="failure", order_id=order_id, payment_id="7", err_code="limit")
        self.assertEqual(Payment.objects.get().status, "FAILURE")
        self.assertFalse(Subscription.objects.exists())

    def test_waiting_for_3ds(self):
        order_id = self.checkout()
        self.webhook(action="subscribe", status="3ds_verify", order_id=order_id, payment_id="8")
        self.assertEqual(Payment.objects.get().status, "PROCESSING")
        self.subscribed(order_id, payment_id="8")
        self.assertTrue(self.user.is_premium())

    def test_new_subscription_closes_cancelled_one(self):
        old = self.premium(status=Subscription.Status.CANCELLED)
        order_id = self.checkout()
        self.webhook(action="subscribe", status="subscribed", order_id=order_id, payment_id="9")
        old.refresh_from_db()
        self.assertEqual(old.status, "EXPIRED")
        self.assertEqual(self.user.subscriptions.get(status="ACTIVE").order_id, order_id)

    def test_renewal_on_due_date(self):
        order_id = self.checkout()
        subscription = self.subscribed(order_id)
        due = timezone.now() + timedelta(hours=2)
        Subscription.objects.filter(pk=subscription.pk).update(next_charge_at=due)
        self.webhook(action="regular", status="success", order_id=order_id, payment_id="100", amount=2.99)
        subscription.refresh_from_db()
        self.assertEqual(subscription.next_charge_at, add_month(due))
        renewal = Payment.objects.get(payment_id="100")
        self.assertEqual((renewal.status, renewal.amount_cents, renewal.subscription), ("SUCCESS", 299, subscription))

    def test_early_renewal_keeps_date(self):
        order_id = self.checkout()
        subscription = self.subscribed(order_id)
        due = subscription.next_charge_at
        self.webhook(action="regular", status="success", order_id=order_id, payment_id="101", amount=2.99)
        subscription.refresh_from_db()
        self.assertEqual(subscription.next_charge_at, due)
        self.assertEqual(Payment.objects.filter(status="SUCCESS").count(), 2)

    def test_failed_renewal(self):
        order_id = self.checkout()
        subscription = self.subscribed(order_id)
        self.webhook(action="regular", status="failure", order_id=order_id, payment_id="102", amount=2.99)
        subscription.refresh_from_db()
        self.assertEqual(subscription.status, "PAST_DUE")
        self.assertFalse(self.user.is_premium())

    def test_paid_after_failure(self):
        order_id = self.checkout()
        subscription = self.subscribed(order_id)
        Subscription.objects.filter(pk=subscription.pk).update(
            status=Subscription.Status.PAST_DUE, next_charge_at=timezone.now() - timedelta(days=1)
        )
        self.webhook(action="regular", status="success", order_id=order_id, payment_id="103", amount=2.99)
        subscription.refresh_from_db()
        self.assertEqual(subscription.status, "ACTIVE")
        self.assertTrue(self.user.is_premium())

    def test_cancelled_in_liqpay(self):
        order_id = self.checkout()
        subscription = self.subscribed(order_id)
        self.webhook(action="subscribe", status="unsubscribed", order_id=order_id, payment_id="2970934681")
        subscription.refresh_from_db()
        self.assertEqual(subscription.status, "CANCELLED")
        self.assertIsNotNone(subscription.cancelled_at)
        self.assertTrue(self.user.is_premium())

    @mock.patch("billing.providers.requests.post", return_value=liqpay_reply(status="unsubscribed"))
    def test_renewal_for_deleted_account_stops_subscription(self, post):
        order_id = self.checkout()
        self.subscribed(order_id)
        self.user.delete()
        self.client.credentials()
        self.webhook(action="regular", status="success", order_id=order_id, payment_id="104", amount=2.99)
        sent = json.loads(base64.b64decode(post.call_args.kwargs["data"]["data"]))
        self.assertEqual((sent["action"], sent["order_id"]), ("unsubscribe", order_id))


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

    @mock.patch("billing.providers.requests.post", return_value=liqpay_reply(status="unsubscribed"))
    def test_cancel(self, post):
        subscription = self.premium()
        response = self.client.post("/api/billing/subscription/cancel/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["status"], "CANCELLED")
        subscription.refresh_from_db()
        self.assertIsNotNone(subscription.cancelled_at)
        self.assertTrue(self.user.is_premium())
        sent = json.loads(base64.b64decode(post.call_args.kwargs["data"]["data"]))
        self.assertEqual((sent["action"], sent["order_id"]), ("unsubscribe", "apx-old"))

    @mock.patch("billing.providers.requests.post")
    def test_cancel_twice(self, post):
        self.premium(status=Subscription.Status.CANCELLED)
        response = self.client.post("/api/billing/subscription/cancel/")
        self.assertEqual(response.data["status"], "CANCELLED")
        post.assert_not_called()

    @mock.patch("billing.providers.requests.post", return_value=liqpay_reply("error", err_code="payment_not_found"))
    def test_cancel_when_liqpay_fails(self, post):
        subscription = self.premium()
        response = self.client.post("/api/billing/subscription/cancel/")
        self.assertEqual(response.status_code, 503)
        subscription.refresh_from_db()
        self.assertEqual(subscription.status, "ACTIVE")

    def test_payment_history(self):
        order_id = self.checkout()
        self.subscribed(order_id)
        Payment.objects.create(user=self.user, plan=self.plan, order_id="apx-open", amount_cents=299)
        other = User.objects.create_user(email="lando@example.com", password=PASSWORD)
        Payment.objects.create(user=other, plan=self.plan, order_id="apx-x", amount_cents=299, status="SUCCESS")
        response = self.client.get("/api/billing/payments/")
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]["status"], "SUCCESS")
        self.assertEqual(response.data[0]["currency"], "USD")


@override_settings(CACHES=LOCAL_CACHE, LIQPAY_PUBLIC_KEY=PUBLIC_KEY, LIQPAY_PRIVATE_KEY=PRIVATE_KEY)
class ExpireTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(email="fan@example.com", password="pass12345")
        self.plan = Plan.objects.get(code="premium_monthly")
        self.now = timezone.now()

    def subscription(self, status, hours):
        return Subscription.objects.create(
            user=self.user,
            plan=self.plan,
            status=status,
            order_id=f"apx-{status}-{hours}",
            next_charge_at=self.now + timedelta(hours=hours),
        )

    @mock.patch("billing.providers.requests.post", return_value=liqpay_reply(status="unsubscribed"))
    def test_statuses(self, post):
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
        self.assertEqual(post.call_count, 1)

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


@override_settings(CACHES=LOCAL_CACHE, LIQPAY_PUBLIC_KEY=PUBLIC_KEY, LIQPAY_PRIVATE_KEY=PRIVATE_KEY)
class AccountDeletionTests(APITestCase):
    @mock.patch("billing.providers.requests.post", return_value=liqpay_reply(status="unsubscribed"))
    def test_delete_stops_subscription_and_keeps_payments(self, post):
        user = User.objects.create_user(email="max@example.com", password=PASSWORD)
        plan = Plan.objects.get(code="premium_monthly")
        subscription = Subscription.objects.create(
            user=user, plan=plan, order_id="apx-1", next_charge_at=timezone.now() + timedelta(days=10)
        )
        Payment.objects.create(
            user=user, subscription=subscription, plan=plan, order_id="apx-1", amount_cents=299, status="SUCCESS"
        )
        response = self.client.post("/api/auth/token/", {"email": user.email, "password": PASSWORD})
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")
        self.assertEqual(self.client.delete("/api/me/", {"password": PASSWORD}).status_code, 204)
        sent = json.loads(base64.b64decode(post.call_args.kwargs["data"]["data"]))
        self.assertEqual((sent["action"], sent["order_id"]), ("unsubscribe", "apx-1"))
        payment = Payment.objects.get()
        self.assertIsNone(payment.user)
        self.assertFalse(Subscription.objects.exists())

    @mock.patch("billing.providers.requests.post", side_effect=requests.ConnectionError("down"))
    def test_delete_when_liqpay_is_down(self, post):
        user = User.objects.create_user(email="max@example.com", password=PASSWORD)
        Subscription.objects.create(
            user=user,
            plan=Plan.objects.get(code="premium_monthly"),
            order_id="apx-2",
            next_charge_at=timezone.now() + timedelta(days=10),
        )
        response = self.client.post("/api/auth/token/", {"email": user.email, "password": PASSWORD})
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")
        with self.assertLogs("billing.services", level="WARNING"):
            self.assertEqual(self.client.delete("/api/me/", {"password": PASSWORD}).status_code, 204)
        self.assertFalse(User.objects.filter(pk=user.pk).exists())
