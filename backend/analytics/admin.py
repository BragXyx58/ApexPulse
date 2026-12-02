from django.contrib import admin

from .models import AnalyticsResult


@admin.register(AnalyticsResult)
class AnalyticsResultAdmin(admin.ModelAdmin):
    list_display = ("session", "kind", "params_hash", "created_at")
    list_filter = ("kind",)
    list_select_related = ("session__event",)
    readonly_fields = ("session", "kind", "params_hash", "params", "data", "created_at")

    def has_add_permission(self, request):
        return False
