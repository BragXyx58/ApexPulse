import calendar
import logging
import uuid
from datetime import timedelta

from django.conf import settings
from django.core.cache import cache
from django.db import transaction
from django.utils import timezone

from config.exceptions import AlreadyPremium, InvalidSignature, PaymentUnavailable

from .models import Payment, Subscription
from .providers import ProviderError, get_provider

logger = logging.getLogger(__name__)

GRACE = timedelta(days=1)
PAST_DUE_LIMIT = timedelta(days=3)
CHECKOUT_TTL = timedelta(days=1)
STATUS_PAUSE = 5
UNSETTLED = (Payment.Status.CREATED, Payment.Status.FAILURE)


def add_month(moment):
    year, month = (moment.year + 1, 1) if moment.month == 12 else (moment.year, moment.month + 1)
    day = min(moment.day, calendar.monthrange(year, month)[1])
    return moment.replace(year=year, month=month, day=day)


def webhook_url():
    if not settings.BACKEND_URL:
        return ""
    return f"{settings.BACKEND_URL.rstrip('/')}/api/billing/webhook/monobank/"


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
            checkout = self.provider.create_checkout(
                amount_cents=plan.price_cents,
                currency=plan.currency,
                redirect_url=f"{settings.FRONTEND_URL}/billing/return?order={order_id}",
                webhook_url=webhook_url(),
            )
        except ProviderError as exc:
            logger.warning("Checkout for %s failed: %s", user.pk, exc)
            raise PaymentUnavailable() from None
        payment = Payment.objects.create(
            user=user,
            plan=plan,
            order_id=order_id,
            checkout_id=checkout["id"],
            amount_cents=plan.price_cents,
            currency=plan.currency,
        )
        return payment, {"url": checkout["url"]}

    def check(self, user, order_id):
        payment = user.payments.filter(order_id=order_id).order_by("created_at", "id").first()
        if payment is None or payment.status not in UNSETTLED or not payment.checkout_id:
            return payment
        if not cache.add(f"monobank-checkout:{order_id}", True, STATUS_PAUSE):
            return payment
        return self._settle(payment)

    def handle_webhook(self, payload, signature):
        try:
            event = self.provider.event(payload, signature)
        except ProviderError:
            raise InvalidSignature() from None
        mono_id = event.get("subscriptionId") if isinstance(event, dict) else None
        if not mono_id:
            return None
        payment = Payment.objects.filter(checkout_id=mono_id, status__in=UNSETTLED).first()
        if payment is not None:
            return self._settle(payment)
        subscription = Subscription.objects.filter(mono_id=mono_id).first()
        if subscription is not None:
            self._refresh(subscription, timezone.now())
        return subscription

    def cancel(self, subscription):
        if subscription.status not in (Subscription.Status.ACTIVE, Subscription.Status.PAST_DUE):
            return subscription
        active = subscription.status == Subscription.Status.ACTIVE
        if subscription.mono_id:
            try:
                self.provider.cancel(subscription.mono_id)
            except ProviderError:
                raise PaymentUnavailable() from None
        subscription.status = Subscription.Status.CANCELLED if active else Subscription.Status.EXPIRED
        subscription.cancelled_at = timezone.now()
        subscription.save(update_fields=["status", "cancelled_at"])
        return subscription

    def cancel_for_deletion(self, user):
        open_statuses = (Subscription.Status.ACTIVE, Subscription.Status.PAST_DUE)
        for mono_id in user.subscriptions.filter(status__in=open_statuses).values_list("mono_id", flat=True):
            self._stop_quietly(mono_id)

    def expire_overdue(self, now=None):
        now = now or timezone.now()
        subscriptions = Subscription.objects.all()
        for subscription in subscriptions.filter(
            status__in=(Subscription.Status.ACTIVE, Subscription.Status.PAST_DUE), next_charge_at__lt=now - GRACE
        ).exclude(mono_id=""):
            self._refresh(subscription, now)
        past_due = subscriptions.filter(status=Subscription.Status.ACTIVE, next_charge_at__lt=now - GRACE).update(
            status=Subscription.Status.PAST_DUE
        )
        expired = 0
        for subscription in subscriptions.filter(
            status=Subscription.Status.PAST_DUE, next_charge_at__lt=now - PAST_DUE_LIMIT
        ):
            self._stop_quietly(subscription.mono_id)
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

    def _settle(self, payment):
        try:
            remote = self.provider.subscription(payment.checkout_id)
        except ProviderError as exc:
            logger.info("monobank subscription %s: %s", payment.checkout_id, exc)
            return payment
        if remote["paid"]:
            return self._paid(payment.checkout_id, remote)
        if remote["failed"] and payment.status == Payment.Status.CREATED:
            payment.status = Payment.Status.FAILURE
            payment.save(update_fields=["status"])
        return payment

    @transaction.atomic
    def _paid(self, checkout_id, remote):
        payment = Payment.objects.select_for_update().filter(checkout_id=checkout_id).first()
        if payment is None or payment.status == Payment.Status.SUCCESS:
            return payment
        payment.status = Payment.Status.SUCCESS
        payment.paid_at = timezone.now()
        payment.webhook_payload = {"event": "checkout", "subscription": checkout_id}
        payment.subscription = self._activate(payment, checkout_id, remote["next_charge"])
        payment.save()
        return payment

    def _activate(self, payment, mono_id, next_charge):
        if payment.user is None:
            self._stop_quietly(mono_id)
            return None
        now = timezone.now()
        subscription = Subscription.objects.create(
            user=payment.user,
            plan=payment.plan,
            order_id=payment.order_id,
            mono_id=mono_id,
            started_at=now,
            next_charge_at=next_charge or add_month(now),
        )
        older = payment.user.subscriptions.exclude(pk=subscription.pk).exclude(status=Subscription.Status.EXPIRED)
        for previous in older:
            if previous.status in (Subscription.Status.ACTIVE, Subscription.Status.PAST_DUE):
                self._stop_quietly(previous.mono_id)
            previous.status = Subscription.Status.EXPIRED
            previous.save(update_fields=["status"])
        return subscription

    def _refresh(self, subscription, now):
        due = (subscription.next_charge_at or now) - GRACE
        try:
            remote = self.provider.subscription(subscription.mono_id)
            charges = self.provider.charges(subscription.mono_id, due)
        except ProviderError as exc:
            logger.info("monobank subscription %s: %s", subscription.mono_id, exc)
            return
        charges = [charge for charge in charges if charge["charged_at"] >= due]
        paid = [charge for charge in charges if charge["status"] == "success"]
        failed = [charge for charge in charges if charge["status"] == "failed"]
        with transaction.atomic():
            subscription = Subscription.objects.select_for_update().get(pk=subscription.pk)
            for charge in paid + failed:
                self._record(subscription, charge)
            if subscription.status == Subscription.Status.EXPIRED:
                if remote["active"]:
                    self._stop_quietly(subscription.mono_id)
                return
            if paid:
                later = remote["next_charge"]
                current = subscription.next_charge_at or now
                subscription.next_charge_at = later if later and later > current else add_month(current)
                subscription.status = Subscription.Status.ACTIVE
            elif failed and subscription.status == Subscription.Status.ACTIVE:
                subscription.status = Subscription.Status.PAST_DUE
            if not remote["active"]:
                if subscription.status == Subscription.Status.ACTIVE:
                    subscription.status = Subscription.Status.CANCELLED
                    subscription.cancelled_at = subscription.cancelled_at or now
                elif subscription.status == Subscription.Status.PAST_DUE:
                    subscription.status = Subscription.Status.EXPIRED
            subscription.save(update_fields=["status", "next_charge_at", "cancelled_at"])

    def _record(self, subscription, charge):
        paid = charge["status"] == "success"
        Payment.objects.get_or_create(
            payment_id=charge["id"],
            defaults={
                "user": subscription.user,
                "subscription": subscription,
                "plan": subscription.plan,
                "order_id": subscription.order_id,
                "amount_cents": charge["amount_cents"] or subscription.plan.price_cents,
                "currency": subscription.plan.currency,
                "status": Payment.Status.SUCCESS if paid else Payment.Status.FAILURE,
                "paid_at": charge["charged_at"] if paid else None,
                "webhook_payload": {"event": "charge", "subscription": subscription.mono_id},
            },
        )

    def _stop_quietly(self, mono_id):
        if not mono_id:
            return
        try:
            self.provider.cancel(mono_id)
        except ProviderError as exc:
            logger.warning("Could not stop %s: %s", mono_id, exc)
