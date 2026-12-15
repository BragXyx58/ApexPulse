from django.conf import settings
from django.db import models
from django.utils import timezone

CURRENCIES = {840: "USD", 978: "EUR", 980: "UAH"}


class Plan(models.Model):
    code = models.CharField(max_length=20, unique=True)
    name = models.CharField(max_length=50)
    price_cents = models.PositiveIntegerField(help_text="299 = $2.99.")
    currency = models.PositiveSmallIntegerField(default=840, help_text="ISO 4217 code, 840 = USD.")
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["price_cents"]

    def __str__(self):
        return self.name

    @property
    def currency_code(self):
        return CURRENCIES[self.currency]


class Subscription(models.Model):
    class Status(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        PAST_DUE = "PAST_DUE", "Past due"
        CANCELLED = "CANCELLED", "Cancelled"
        EXPIRED = "EXPIRED", "Expired"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="subscriptions")
    plan = models.ForeignKey(Plan, on_delete=models.PROTECT, related_name="subscriptions")
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.ACTIVE)
    order_id = models.CharField(max_length=64, blank=True, help_text="Our order_id of the first payment.")
    mono_id = models.CharField(max_length=64, blank=True, db_index=True, help_text="monobank subscription id.")
    started_at = models.DateTimeField(default=timezone.now)
    next_charge_at = models.DateTimeField(null=True, blank=True, help_text="Premium is on until this moment.")
    cancelled_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-started_at"]

    def __str__(self):
        return f"{self.user} {self.plan} {self.status}"

    def is_active(self):
        if self.status not in (self.Status.ACTIVE, self.Status.CANCELLED):
            return False
        return self.next_charge_at is not None and self.next_charge_at > timezone.now()


class Payment(models.Model):
    class Status(models.TextChoices):
        CREATED = "CREATED", "Created"
        PROCESSING = "PROCESSING", "Processing"
        SUCCESS = "SUCCESS", "Success"
        FAILURE = "FAILURE", "Failure"
        EXPIRED = "EXPIRED", "Expired"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="payments"
    )
    subscription = models.ForeignKey(
        Subscription, on_delete=models.SET_NULL, null=True, blank=True, related_name="payments"
    )
    plan = models.ForeignKey(Plan, on_delete=models.PROTECT, related_name="payments")
    order_id = models.CharField(max_length=64, db_index=True)
    checkout_id = models.CharField(
        max_length=255, blank=True, db_index=True, help_text="monobank subscription id created at checkout."
    )
    payment_id = models.CharField(
        max_length=64, unique=True, null=True, blank=True, help_text="monobank charge: subscription id and time."
    )
    amount_cents = models.PositiveIntegerField()
    currency = models.PositiveSmallIntegerField(default=840)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.CREATED)
    created_at = models.DateTimeField(auto_now_add=True)
    paid_at = models.DateTimeField(null=True, blank=True)
    webhook_payload = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.order_id} {self.status}"

    @property
    def currency_code(self):
        return CURRENCIES.get(self.currency, str(self.currency))
