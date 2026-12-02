from datetime import timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone

from .models import Plan, Subscription

User = get_user_model()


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
