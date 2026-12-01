from django.contrib import admin
from django_celery_beat.models import ClockedSchedule, IntervalSchedule, SolarSchedule

from .models import Circuit, Event, Series, Session, SyncRun

admin.site.unregister([ClockedSchedule, IntervalSchedule, SolarSchedule])


@admin.register(Series)
class SeriesAdmin(admin.ModelAdmin):
    list_display = ("name", "code", "source", "external_id", "color", "is_active")
    list_editable = ("is_active",)


@admin.register(Circuit)
class CircuitAdmin(admin.ModelAdmin):
    list_display = ("name", "locality", "country")
    search_fields = ("name", "locality", "country")


class SessionInline(admin.TabularInline):
    model = Session
    fields = ("type", "name", "start_time", "external_id")
    extra = 0


@admin.register(Event)
class EventAdmin(admin.ModelAdmin):
    list_display = ("name", "series", "season", "round", "start_date", "end_date", "is_cancelled")
    list_filter = ("series", "season", "is_cancelled")
    search_fields = ("name", "circuit__name")
    autocomplete_fields = ("circuit",)
    date_hierarchy = "start_date"
    inlines = [SessionInline]


@admin.register(SyncRun)
class SyncRunAdmin(admin.ModelAdmin):
    list_display = ("started_at", "source", "task", "status", "http_status", "created_count", "updated_count")
    list_filter = ("source", "status")

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False
