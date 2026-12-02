from django.contrib import admin

from .models import (
    Constructor,
    ConstructorStanding,
    Driver,
    DriverSeason,
    DriverStanding,
    Lap,
    PitStop,
    SessionInterruption,
    SessionResult,
    Stint,
)


class ReadOnlyAdmin(admin.ModelAdmin):
    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False


class DriverSeasonInline(admin.TabularInline):
    model = DriverSeason
    fields = ("season", "team_name", "position", "points", "wins")
    extra = 0

    def has_add_permission(self, request, obj=None):
        return False

    def has_change_permission(self, request, obj=None):
        return False


@admin.register(Driver)
class DriverAdmin(ReadOnlyAdmin):
    list_display = ("code", "first_name", "last_name", "number", "nationality")
    search_fields = ("first_name", "last_name", "code", "jolpica_id")
    inlines = [DriverSeasonInline]


@admin.register(Constructor)
class ConstructorAdmin(ReadOnlyAdmin):
    list_display = ("name", "nationality", "color")
    search_fields = ("name", "jolpica_id")


@admin.register(SessionResult)
class SessionResultAdmin(ReadOnlyAdmin):
    list_display = ("session", "position_text", "driver", "constructor", "grid", "points", "status")
    list_filter = ("session__event__season", "session__type")
    search_fields = ("driver__last_name", "session__event__name")
    list_select_related = ("session__event", "driver", "constructor")


@admin.register(DriverStanding)
class DriverStandingAdmin(ReadOnlyAdmin):
    list_display = ("event", "position", "driver", "points", "wins")
    list_filter = ("event__season",)
    list_select_related = ("event__series", "driver")


@admin.register(ConstructorStanding)
class ConstructorStandingAdmin(ReadOnlyAdmin):
    list_display = ("event", "position", "constructor", "points", "wins")
    list_filter = ("event__season",)
    list_select_related = ("event__series", "constructor")


@admin.register(Lap)
class LapAdmin(ReadOnlyAdmin):
    list_display = ("session", "driver", "lap_number", "lap_time_ms", "is_pit_out_lap")
    list_filter = ("session__event__season",)
    search_fields = ("driver__code", "session__event__name")
    list_select_related = ("session__event", "driver")


@admin.register(Stint)
class StintAdmin(ReadOnlyAdmin):
    list_display = ("session", "driver", "stint_number", "compound", "lap_start", "lap_end")
    list_filter = ("compound",)
    list_select_related = ("session__event", "driver")


@admin.register(PitStop)
class PitStopAdmin(ReadOnlyAdmin):
    list_display = ("session", "driver", "lap", "duration_s", "kind")
    list_filter = ("kind",)
    list_select_related = ("session__event", "driver")


@admin.register(SessionInterruption)
class SessionInterruptionAdmin(ReadOnlyAdmin):
    list_display = ("session", "kind", "lap", "started_at", "ended_at")
    list_filter = ("kind",)
    list_select_related = ("session__event",)
