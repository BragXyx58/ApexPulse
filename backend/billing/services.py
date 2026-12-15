import calendar
import logging
import uuid
from datetime import datetime, timedelta
from datetime import timezone as dt_timezone

from django.conf import settings
from django.core.cache import cache
from django.db import transaction
from django.utils import timezone

from config.exceptions import AlreadyPremium, InvalidSignature, PaymentUnavailable

from .models import Payment, Subscription
from .providers import ProviderError, get_provider, invoice_subscription

logger = logging.getLogger(__name__)

GRACE = timedelta(days=1)
PAST_DUE_LIMIT = timedelta(days=3)
CHECKOUT_TTL = timedelta(days=1)
STATUS_PAUSE = 5
LIVE = {"active", "trialing"}
CYCLE = "subscription_cycle"


def add_month(moment):
    year, month = (moment.year + 1, 1) if moment.month == 12 else (moment.year, moment.month + 1)
    day = min(moment.day, calendar.monthrange(year, month)[1])
    return moment.replace(year=year, month=month, day=day)


def from_stamp(value):
    return datetime.fromtimestamp(value, dt_timezone.utc) if value else None


def invoice_period_end(invoice):
    lines = invoice.get("lines", {}).get("data", [])
    return from_stamp(lines[0].get("period", {}).get("end")) if lines else None


class SubscriptionService:
    def __init__(self, provider=None):
        self.provider = provider or get_provider()

    def current(self, user):
        return user.subscriptions.select_related("plan").first()

    def start_checkout(self, user, plan):
        if not self.provider.configured:
            raise PaymentUnavailable()
        now = timezone.now()
        if user.subscriptions.filter(status=Subscription.Status.ACTIVE, next_charge_at__gt=now).exists():
            raise AlreadyPremium()
        order_id = f"apx-{user.pk}-{uuid.uuid4().hex[:12]}"
        try:
            session = self.provider.create_checkout(
                order_id=order_id,
                amount_cents=plan.price_cents,
                currency=plan.currency_code,
                product=f"ApexPulse {plan.name}",
                email=user.email,
                success_url=f"{settings.FRONTEND_URL}/billing/return?order={order_id}",
                cancel_url=f"{settings.FRONTEND_URL}/pricing",
            )
        except ProviderError as exc:
            logger.warning("Checkout for %s failed: %s", user.pk, exc)
            raise PaymentUnavailable() from None
        payment = Payment.objects.create(
            user=user,
            plan=plan,
            order_id=order_id,
            checkout_id=session["id"],
            amount_cents=plan.price_cents,
            currency=plan.currency,
        )
        return payment, {"url": session["url"]}

    def check(self, user, order_id):
        payment = user.payments.filter(order_id=order_id).order_by("created_at", "id").first()
        if payment is None or payment.status != Payment.Status.CREATED or not payment.checkout_id:
            return payment
        if not cache.add(f"stripe-checkout:{order_id}", True, STATUS_PAUSE):
            return payment
        try:
            session = self.provider.checkout(payment.checkout_id)
        except ProviderError as exc:
            logger.info("Stripe checkout %s: %s", payment.checkout_id, exc)
            return payment
        if session["paid"]:
            self._paid(payment.checkout_id, session)
            payment.refresh_from_db()
        return payment

    def handle_webhook(self, payload, signature):
        try:
            event = self.provider.event(payload, signature)
        except ProviderError:
            raise InvalidSignature() from None
        kind = event.get("type", "")
        item = event.get("data", {}).get("object", {})
        if kind == "checkout.session.completed" and item.get("payment_status") == "paid":
            session = {"subscription": item.get("subscription"), "invoice": item.get("invoice"), "period_end": None}
            return self._paid(item.get("id"), session)
        if kind in ("invoice.paid", "invoice.payment_failed") and item.get("billing_reason") == CYCLE:
            return self._cycle(item, paid=kind == "invoice.paid")
        if kind == "customer.subscription.deleted":
            return self._closed(item.get("id"), ended=True)
        if kind == "customer.subscription.updated" and item.get("cancel_at_period_end"):
            return self._closed(item.get("id"), ended=False)
        return None

    def cancel(self, subscription):
        if subscription.status not in (Subscription.Status.ACTIVE, Subscription.Status.PAST_DUE):
            return subscription
        active = subscription.status == Subscription.Status.ACTIVE
        if subscription.stripe_id:
            try:
                self.provider.cancel(subscription.stripe_id, at_period_end=active)
            except ProviderError:
                raise PaymentUnavailable() from None
        subscription.status = Subscription.Status.CANCELLED if active else Subscription.Status.EXPIRED
        subscription.cancelled_at = timezone.now()
        subscription.save(update_fields=["status", "cancelled_at"])
        return subscription

    def cancel_for_deletion(self, user):
        open_statuses = (Subscription.Status.ACTIVE, Subscription.Status.PAST_DUE, Subscription.Status.CANCELLED)
        for stripe_id in user.subscriptions.filter(status__in=open_statuses).values_list("stripe_id", flat=True):
            self._stop_quietly(stripe_id)

    def expire_overdue(self, now=None):
        now = now or timezone.now()
        subscriptions = Subscription.objects.all()
        for subscription in subscriptions.filter(
            status__in=(Subscription.Status.ACTIVE, Subscription.Status.PAST_DUE), next_charge_at__lt=now - GRACE
        ).exclude(stripe_id=""):
            self._refresh(subscription, now)
        past_due = subscriptions.filter(status=Subscription.Status.ACTIVE, next_charge_at__lt=now - GRACE).update(
            status=Subscription.Status.PAST_DUE
        )
        expired = 0
        for subscription in subscriptions.filter(
            status=Subscription.Status.PAST_DUE, next_charge_at__lt=now - PAST_DUE_LIMIT
        ):
            self._stop_quietly(subscription.stripe_id)
            subscription.status = Subscription.Status.EXPIRED
            subscription.save(update_fields=["status"])
            expired += 1
        expired += subscriptions.filter(status=Subscription.Status.CANCELLED, next_charge_at__lte=now).update(
            status=Subscription.Status.EXPIRED
        )
        Payment.objects.filter(status=Payment.Status.CREATED, created_at__lt=now - CHECKOUT_TTL).update(
            status=Payment.Status.EXPIRED
        )
        return {"past_due": past_due, "expired": expired}

    @transaction.atomic
    def _paid(self, checkout_id, session):
        payment = Payment.objects.select_for_update().filter(checkout_id=checkout_id).first() if checkout_id else None
        if payment is None or payment.status == Payment.Status.SUCCESS:
            return payment
        payment.status = Payment.Status.SUCCESS
        payment.payment_id = session.get("invoice") or None
        payment.paid_at = timezone.now()
        payment.webhook_payload = {"event": "checkout", "subscription": session.get("subscription")}
        payment.subscription = self._activate(payment, session.get("subscription") or "", session.get("period_end"))
        payment.save()
        return payment

    def _activate(self, payment, stripe_id, period_end):
        if payment.user is None:
            self._stop_quietly(stripe_id)
            return None
        now = timezone.now()
        subscription = Subscription.objects.create(
            user=payment.user,
            plan=payment.plan,
            order_id=payment.order_id,
            stripe_id=stripe_id,
            started_at=now,
            next_charge_at=from_stamp(period_end) or add_month(now),
        )
        older = payment.user.subscriptions.exclude(pk=subscription.pk).exclude(status=Subscription.Status.EXPIRED)
        for previous in older:
            if previous.status in (Subscription.Status.ACTIVE, Subscription.Status.PAST_DUE):
                self._stop_quietly(previous.stripe_id)
            previous.status = Subscription.Status.EXPIRED
            previous.save(update_fields=["status"])
        return subscription

    @transaction.atomic
    def _cycle(self, invoice, paid):
        stripe_id = invoice_subscription(invoice)
        if not stripe_id:
            return None
        subscription = Subscription.objects.select_for_update().filter(stripe_id=stripe_id).first()
        if subscription is None:
            return None
        payment = Payment.objects.filter(payment_id=invoice.get("id")).first()
        if payment is not None and payment.status == Payment.Status.SUCCESS:
            return payment
        payment = payment or Payment(
            user=subscription.user,
            subscription=subscription,
            plan=subscription.plan,
            order_id=subscription.order_id,
            payment_id=invoice.get("id"),
            currency=subscription.plan.currency,
        )
        payment.amount_cents = invoice.get("amount_paid") or invoice.get("amount_due") or subscription.plan.price_cents
        payment.status = Payment.Status.SUCCESS if paid else Payment.Status.FAILURE
        payment.paid_at = timezone.now() if paid else None
        payment.webhook_payload = {"event": "invoice", "subscription": stripe_id}
        payment.save()

        if subscription.status == Subscription.Status.EXPIRED:
            self._stop_quietly(stripe_id)
        elif paid:
            subscription.next_charge_at = invoice_period_end(invoice) or add_month(subscription.next_charge_at)
            if subscription.status == Subscription.Status.PAST_DUE:
                subscription.status = Subscription.Status.ACTIVE
            subscription.save(update_fields=["status", "next_charge_at"])
        elif subscription.status == Subscription.Status.ACTIVE:
            subscription.status = Subscription.Status.PAST_DUE
            subscription.save(update_fields=["status"])
        return payment

    def _closed(self, stripe_id, ended):
        subscription = Subscription.objects.filter(stripe_id=stripe_id).first() if stripe_id else None
        if subscription is None:
            return None
        if subscription.status == Subscription.Status.ACTIVE:
            subscription.status = Subscription.Status.CANCELLED
            subscription.cancelled_at = timezone.now()
        elif subscription.status == Subscription.Status.PAST_DUE and ended:
            subscription.status = Subscription.Status.EXPIRED
        subscription.save(update_fields=["status", "cancelled_at"])
        return subscription

    def _refresh(self, subscription, now):
        try:
            remote = self.provider.subscription(subscription.stripe_id)
        except ProviderError as exc:
            logger.info("Stripe subscription %s: %s", subscription.stripe_id, exc)
            return
        end = from_stamp(remote["period_end"])
        if remote["status"] not in LIVE or end is None or end <= subscription.next_charge_at:
            return
        if remote["invoice"]:
            self._record_renewal(subscription, remote["invoice"], now)
        subscription.next_charge_at = end
        subscription.status = (
            Subscription.Status.CANCELLED if remote["cancel_at_period_end"] else Subscription.Status.ACTIVE
        )
        subscription.save(update_fields=["status", "next_charge_at"])

    def _record_renewal(self, subscription, invoice_id, now):
        Payment.objects.get_or_create(
            payment_id=invoice_id,
            defaults={
                "user": subscription.user,
                "subscription": subscription,
                "plan": subscription.plan,
                "order_id": subscription.order_id,
                "amount_cents": subscription.plan.price_cents,
                "currency": subscription.plan.currency,
                "status": Payment.Status.SUCCESS,
                "paid_at": now,
                "webhook_payload": {"event": "refresh", "subscription": subscription.stripe_id},
            },
        )

    def _stop_quietly(self, stripe_id):
        if not stripe_id:
            return
        try:
            self.provider.cancel(stripe_id, at_period_end=False)
        except ProviderError as exc:
            logger.warning("Could not stop %s: %s", stripe_id, exc)
