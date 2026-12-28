from django.contrib import admin

from .models import PushDelivery, PushSubscription


@admin.register(PushSubscription)
class PushSubscriptionAdmin(admin.ModelAdmin):
    list_display = ("user", "user_agent", "created_at")
    search_fields = ("user__email",)
    readonly_fields = ("user", "endpoint", "p256dh", "auth", "user_agent", "created_at")

    def has_add_permission(self, request):
        return False


@admin.register(PushDelivery)
class PushDeliveryAdmin(admin.ModelAdmin):
    list_display = ("user", "session", "sent_at")
    search_fields = ("user__email",)
    readonly_fields = ("user", "session", "sent_at")

    def has_add_permission(self, request):
        return False
