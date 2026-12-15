from django.urls import path

from .views import PaymentView

urlpatterns = [
    path("plans/", PaymentView.as_view({"get": "plans"}), name="plans"),
    path("billing/checkout/", PaymentView.as_view({"post": "checkout"}), name="billing_checkout"),
    path("billing/webhook/monobank/", PaymentView.as_view({"post": "webhook"}), name="billing_webhook"),
    path("billing/subscription/", PaymentView.as_view({"get": "subscription"}), name="billing_subscription"),
    path("billing/subscription/cancel/", PaymentView.as_view({"post": "cancel"}), name="billing_cancel"),
    path("billing/payments/", PaymentView.as_view({"get": "payments"}), name="billing_payments"),
    path("billing/payments/check/", PaymentView.as_view({"post": "check"}), name="billing_payment_check"),
]
