from django.contrib import admin

from .models import Plan, Subscription


@admin.register(Plan)
class PlanAdmin(admin.ModelAdmin):
    list_display = ("name", "code", "price_cents", "currency", "is_active")
    list_editable = ("is_active",)


@admin.register(Subscription)
class SubscriptionAdmin(admin.ModelAdmin):
    list_display = ("user", "plan", "status", "started_at", "next_charge_at", "cancelled_at")
    list_filter = ("status", "plan")
    search_fields = ("user__email",)
    autocomplete_fields = ("user",)
    readonly_fields = ("mono_wallet_id",)
