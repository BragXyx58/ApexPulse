from django.contrib import admin

from .models import RaceReport


@admin.register(RaceReport)
class RaceReportAdmin(admin.ModelAdmin):
    list_display = ("event", "status", "generated_at")
    list_filter = ("status", "event__season")
    search_fields = ("event__name",)
    readonly_fields = ("event", "status", "pdf_file", "generated_at", "error")

    def has_add_permission(self, request):
        return False
