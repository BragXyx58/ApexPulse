from django.conf import settings
from django.db import models
from django.utils import timezone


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


class Subscription(models.Model):
    class Status(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        PAST_DUE = "PAST_DUE", "Past due"
        CANCELLED = "CANCELLED", "Cancelled"
        EXPIRED = "EXPIRED", "Expired"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="subscriptions")
    plan = models.ForeignKey(Plan, on_delete=models.PROTECT, related_name="subscriptions")
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.ACTIVE)
    mono_wallet_id = models.CharField(max_length=64, blank=True, help_text="Saved card token.")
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
