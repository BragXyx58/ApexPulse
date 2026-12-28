from django.conf import settings
from django.db import models


class PushSubscription(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="push_subscriptions")
    endpoint = models.URLField(max_length=500, unique=True)
    p256dh = models.CharField(max_length=200)
    auth = models.CharField(max_length=100)
    user_agent = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]

    def __str__(self):
        return f"{self.user} · {self.user_agent[:40] or 'device'}"


class PushDelivery(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="push_deliveries")
    session = models.ForeignKey("schedule.Session", on_delete=models.CASCADE, related_name="+")
    minutes = models.PositiveSmallIntegerField(default=15)
    sent_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-sent_at"]
        verbose_name_plural = "push deliveries"
        constraints = [
            models.UniqueConstraint(fields=["user", "session", "minutes"], name="unique_push_delivery"),
        ]

    def __str__(self):
        return f"{self.user} → {self.session}, {self.minutes} min"
