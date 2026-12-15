from django.contrib import admin

from .models import Payment, Plan, Subscription


@admin.register(Plan)
class PlanAdmin(admin.ModelAdmin):
    list_display = ("name", "code", "price_cents", "currency", "is_active")
    list_editable = ("is_active",)


@admin.register(Subscription)
class SubscriptionAdmin(admin.ModelAdmin):
    list_display = ("user", "plan", "status", "started_at", "next_charge_at", "cancelled_at")
    list_filter = ("status", "plan")
    search_fields = ("user__email", "order_id", "stripe_id")
    autocomplete_fields = ("user",)
    readonly_fields = ("order_id", "stripe_id")


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ("order_id", "user", "amount_cents", "currency", "status", "created_at", "paid_at")
    list_filter = ("status",)
    search_fields = ("order_id", "checkout_id", "payment_id", "user__email")
    readonly_fields = [field.name for field in Payment._meta.fields]

    def has_add_permission(self, request):
        return False
