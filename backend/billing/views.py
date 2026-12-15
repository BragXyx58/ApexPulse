from rest_framework import status, viewsets
from rest_framework.exceptions import NotFound
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from accounts.permissions import IsPremium

from .models import Payment, Plan, Subscription
from .serializers import CheckoutSerializer, PaymentSerializer, PlanSerializer, SubscriptionSerializer
from .services import SubscriptionService


class PaymentView(viewsets.ViewSet):
    throttle_scope = "webhook"

    def get_permissions(self):
        if self.action in {"plans", "webhook"}:
            return [AllowAny()]
        if self.action == "cancel":
            return [IsAuthenticated(), IsPremium()]
        return [IsAuthenticated()]

    def get_throttles(self):
        if self.action == "webhook":
            return [ScopedRateThrottle()]
        return super().get_throttles()

    def plans(self, request):
        return Response(PlanSerializer(Plan.objects.filter(is_active=True), many=True).data)

    def checkout(self, request):
        serializer = CheckoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        plan = serializer.validated_data.get("plan") or Plan.objects.filter(is_active=True).first()
        payment, form = SubscriptionService().start_checkout(request.user, plan)
        return Response({"order_id": payment.order_id, "checkout": form}, status=status.HTTP_201_CREATED)

    def webhook(self, request):
        SubscriptionService().handle_webhook(request.body, request.META.get("HTTP_STRIPE_SIGNATURE", ""))
        return Response(status=status.HTTP_200_OK)

    def subscription(self, request):
        subscription = SubscriptionService().current(request.user)
        return Response(
            {
                "is_premium": request.user.is_premium(),
                "subscription": SubscriptionSerializer(subscription).data if subscription else None,
            }
        )

    def cancel(self, request):
        open_statuses = (Subscription.Status.ACTIVE, Subscription.Status.PAST_DUE)
        subscription = request.user.subscriptions.filter(status__in=open_statuses).first()
        service = SubscriptionService()
        if subscription is not None:
            subscription = service.cancel(subscription)
        else:
            subscription = service.current(request.user)
        return Response(SubscriptionSerializer(subscription).data)

    def check(self, request):
        payment = SubscriptionService().check(request.user, str(request.data.get("order_id", "")))
        if payment is None:
            raise NotFound()
        return Response(PaymentSerializer(payment).data)

    def payments(self, request):
        payments = request.user.payments.exclude(status__in=[Payment.Status.CREATED, Payment.Status.EXPIRED])
        return Response(PaymentSerializer(payments.select_related("plan"), many=True).data)
