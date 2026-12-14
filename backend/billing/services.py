import calendar
import logging
import uuid
from datetime import timedelta
from decimal import Decimal, InvalidOperation

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from config.exceptions import AlreadyPremium, InvalidSignature, PaymentUnavailable

from .models import Payment, Subscription
from .providers import ProviderError, get_provider

logger = logging.getLogger(__name__)

GRACE = timedelta(days=1)
PAST_DUE_LIMIT = timedelta(days=3)
EARLY_RENEWAL = timedelta(days=3)
CHECKOUT_TTL = timedelta(days=1)

SUCCESS = {"success", "subscribed"}
FAILURE = {"failure", "error", "reversed"}
PAYLOAD_KEYS = (
    "action",
    "status",
    "order_id",
    "payment_id",
    "liqpay_order_id",
    "amount",
    "currency",
    "paytype",
    "end_date",
    "err_code",
    "err_description",
)


def add_month(moment):
    year, month = (moment.year + 1, 1) if moment.month == 12 else (moment.year, moment.month + 1)
    day = min(moment.day, calendar.monthrange(year, month)[1])
    return moment.replace(year=year, month=month, day=day)


def payment_status(liqpay_status):
    if liqpay_status in SUCCESS:
        return Payment.Status.SUCCESS
    if liqpay_status in FAILURE:
        return Payment.Status.FAILURE
    return Payment.Status.PROCESSING


def amount_cents(payload, default):
    try:
        return int(Decimal(str(payload["amount"])) * 100)
    except (KeyError, InvalidOperation):
        return default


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
        payment = Payment.objects.create(
            user=user,
            plan=plan,
            order_id=f"apx-{user.pk}-{uuid.uuid4().hex[:12]}",
            amount_cents=plan.price_cents,
            currency=plan.currency,
        )
        server_url = f"{settings.BACKEND_URL}/api/billing/webhook/liqpay/" if settings.BACKEND_URL else ""
        form = self.provider.subscribe(
            order_id=payment.order_id,
            amount_cents=plan.price_cents,
            currency=plan.currency,
            description=f"ApexPulse {plan.name}, monthly",
            start=now,
            result_url=f"{settings.FRONTEND_URL}/billing/return?order={payment.order_id}",
            server_url=server_url,
        )
        return payment, form

    @transaction.atomic
    def handle_webhook(self, data, signature):
        if not self.provider.verify(data, signature):
            raise InvalidSignature()
        try:
            payload = self.provider.decode(data)
        except ProviderError:
            raise InvalidSignature() from None
        first = (
            Payment.objects.select_for_update()
            .filter(order_id=payload.get("order_id", ""))
            .order_by("created_at", "id")
            .first()
        )
        if first is None:
            return None
        if payload.get("status") == "unsubscribed":
            self._closed_by_provider(first.subscription)
            return first
        payment_id = str(payload.get("payment_id") or "") or None
        seen = Payment.objects.filter(payment_id=payment_id).first() if payment_id else None
        if seen is not None and seen.status != Payment.Status.PROCESSING:
            return seen
        stored = {key: payload[key] for key in PAYLOAD_KEYS if key in payload}

        if payload.get("action") == "regular":
            return self._renewal(first, stored, payment_id, seen if seen != first else None)
        if first.status == Payment.Status.SUCCESS:
            return first

        first.status = payment_status(payload.get("status"))
        first.payment_id = payment_id
        first.webhook_payload = stored
        if first.status == Payment.Status.SUCCESS:
            first.paid_at = timezone.now()
            first.subscription = self._activate(first)
        first.save()
        return first

    def cancel(self, subscription):
        if subscription.status not in (Subscription.Status.ACTIVE, Subscription.Status.PAST_DUE):
            return subscription
        try:
            self.provider.unsubscribe(subscription.order_id)
        except ProviderError:
            raise PaymentUnavailable() from None
        if subscription.status == Subscription.Status.ACTIVE:
            subscription.status = Subscription.Status.CANCELLED
        else:
            subscription.status = Subscription.Status.EXPIRED
        subscription.cancelled_at = timezone.now()
        subscription.save(update_fields=["status", "cancelled_at"])
        return subscription

    def cancel_for_deletion(self, user):
        open_statuses = (Subscription.Status.ACTIVE, Subscription.Status.PAST_DUE)
        for order_id in user.subscriptions.filter(status__in=open_statuses).values_list("order_id", flat=True):
            self._unsubscribe_quietly(order_id)

    def expire_overdue(self, now=None):
        now = now or timezone.now()
        subscriptions = Subscription.objects.all()
        past_due = subscriptions.filter(status=Subscription.Status.ACTIVE, next_charge_at__lt=now - GRACE).update(
            status=Subscription.Status.PAST_DUE
        )
        expired = 0
        for subscription in subscriptions.filter(
            status=Subscription.Status.PAST_DUE, next_charge_at__lt=now - PAST_DUE_LIMIT
        ):
            self._unsubscribe_quietly(subscription.order_id)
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

    def _activate(self, payment):
        if payment.user is None:
            self._unsubscribe_quietly(payment.order_id)
            return None
        now = timezone.now()
        subscription = Subscription.objects.create(
            user=payment.user,
            plan=payment.plan,
            order_id=payment.order_id,
            started_at=now,
            next_charge_at=add_month(now),
        )
        older = payment.user.subscriptions.exclude(pk=subscription.pk).exclude(status=Subscription.Status.EXPIRED)
        for previous in older:
            if previous.status in (Subscription.Status.ACTIVE, Subscription.Status.PAST_DUE):
                self._unsubscribe_quietly(previous.order_id)
            previous.status = Subscription.Status.EXPIRED
            previous.save(update_fields=["status"])
        return subscription

    def _renewal(self, first, stored, payment_id, payment=None):
        status = payment_status(stored.get("status"))
        now = timezone.now()
        if payment is None:
            payment = Payment(
                user=first.user,
                subscription=first.subscription,
                plan=first.plan,
                order_id=first.order_id,
                payment_id=payment_id,
                amount_cents=amount_cents(stored, first.amount_cents),
                currency=first.currency,
            )
        payment.status = status
        payment.paid_at = now if status == Payment.Status.SUCCESS else None
        payment.webhook_payload = stored
        payment.save()

        subscription = first.subscription
        if subscription is None or subscription.status == Subscription.Status.EXPIRED:
            self._unsubscribe_quietly(first.order_id)
            return payment
        if status == Payment.Status.SUCCESS:
            due = subscription.next_charge_at or now
            if due - now <= EARLY_RENEWAL:
                subscription.next_charge_at = add_month(due)
            if subscription.status == Subscription.Status.CANCELLED:
                self._unsubscribe_quietly(first.order_id)
            else:
                subscription.status = Subscription.Status.ACTIVE
        elif status == Payment.Status.FAILURE and subscription.status == Subscription.Status.ACTIVE:
            subscription.status = Subscription.Status.PAST_DUE
        subscription.save(update_fields=["status", "next_charge_at"])
        return payment

    def _closed_by_provider(self, subscription):
        if subscription is None:
            return
        if subscription.status in (Subscription.Status.ACTIVE, Subscription.Status.PAST_DUE):
            subscription.status = Subscription.Status.CANCELLED
            subscription.cancelled_at = timezone.now()
            subscription.save(update_fields=["status", "cancelled_at"])

    def _unsubscribe_quietly(self, order_id):
        if not order_id:
            return
        try:
            self.provider.unsubscribe(order_id)
        except ProviderError as exc:
            logger.warning("Could not unsubscribe %s: %s", order_id, exc)
