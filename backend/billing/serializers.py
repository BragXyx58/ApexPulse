from rest_framework import serializers

from .models import Payment, Plan, Subscription


class PlanSerializer(serializers.ModelSerializer):
    currency = serializers.CharField(source="currency_code")
    interval = serializers.SerializerMethodField()

    class Meta:
        model = Plan
        fields = ["code", "name", "price_cents", "currency", "interval"]

    def get_interval(self, plan):
        return "month"


class SubscriptionSerializer(serializers.ModelSerializer):
    plan = PlanSerializer()
    is_active = serializers.BooleanField()

    class Meta:
        model = Subscription
        fields = ["plan", "status", "started_at", "next_charge_at", "cancelled_at", "is_active"]


class PaymentSerializer(serializers.ModelSerializer):
    currency = serializers.CharField(source="currency_code")
    plan = serializers.CharField(source="plan.name")

    class Meta:
        model = Payment
        fields = ["id", "order_id", "plan", "amount_cents", "currency", "status", "created_at", "paid_at"]


class CheckoutSerializer(serializers.Serializer):
    plan = serializers.SlugRelatedField(
        slug_field="code", queryset=Plan.objects.filter(is_active=True), required=False
    )
