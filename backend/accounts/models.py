import uuid

from django.contrib.auth.models import AbstractUser
from django.contrib.auth.models import UserManager as DjangoUserManager
from django.contrib.postgres.fields import ArrayField
from django.db import models
from django.utils import timezone as tz


class UserManager(DjangoUserManager):
    def get_by_natural_key(self, email):
        return self.get(email__iexact=email)

    def create_user(self, email, password=None, **extra_fields):
        username = extra_fields.pop("username", email)
        return super().create_user(username, email, password, **extra_fields)

    def create_superuser(self, email, password=None, **extra_fields):
        username = extra_fields.pop("username", email)
        return super().create_superuser(username, email, password, **extra_fields)


def default_notify_minutes():
    return [15]


class User(AbstractUser):
    email = models.EmailField(unique=True)
    timezone = models.CharField(max_length=64, default="UTC")
    ics_token = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    consent_at = models.DateTimeField(null=True, blank=True)
    notify_practice = models.BooleanField(default=False)
    notify_minutes = ArrayField(models.PositiveSmallIntegerField(), default=default_notify_minutes, blank=True)
    theme_constructor = models.ForeignKey(
        "f1.Constructor", on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = []

    objects = UserManager()

    def is_premium(self):
        return self.subscriptions.filter(
            status__in=["ACTIVE", "CANCELLED"], next_charge_at__gt=tz.now()
        ).exists()


class FavoriteSeries(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="favorite_series")
    series = models.ForeignKey("schedule.Series", on_delete=models.CASCADE, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]
        verbose_name_plural = "favorite series"
        constraints = [
            models.UniqueConstraint(fields=["user", "series"], name="unique_favorite_series"),
        ]

    def __str__(self):
        return f"{self.user} → {self.series}"


class FavoriteDriver(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="favorite_drivers")
    driver = models.ForeignKey("f1.Driver", on_delete=models.CASCADE, related_name="+")

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "driver"], name="unique_favorite_driver"),
        ]

    def __str__(self):
        return f"{self.user} → {self.driver}"


class FavoriteConstructor(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="favorite_constructors")
    constructor = models.ForeignKey("f1.Constructor", on_delete=models.CASCADE, related_name="+")

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "constructor"], name="unique_favorite_constructor"),
        ]

    def __str__(self):
        return f"{self.user} → {self.constructor}"


class DashboardBlock(models.Model):
    class Kind(models.TextChoices):
        NEXT_SESSION = "NEXT_SESSION", "Next session"
        FAV_DRIVERS = "FAV_DRIVERS", "Favourite drivers"
        LATEST_REPORT = "LATEST_REPORT", "Latest report"
        RIVALRY = "RIVALRY", "Rivalry"

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="dashboard_blocks")
    kind = models.CharField(max_length=20, choices=Kind.choices)
    position = models.PositiveSmallIntegerField()
    is_visible = models.BooleanField(default=True)

    class Meta:
        ordering = ["position", "id"]
        constraints = [
            models.UniqueConstraint(fields=["user", "kind"], name="unique_dashboard_block"),
        ]

    def __str__(self):
        return f"{self.user} {self.kind}"
