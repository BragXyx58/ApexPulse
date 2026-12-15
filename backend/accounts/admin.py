from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as DjangoUserAdmin

from .forms import UserChangeForm, UserCreationForm
from .models import DashboardBlock, FavoriteConstructor, FavoriteDriver, FavoriteSeries, User


class FavoriteSeriesInline(admin.TabularInline):
    model = FavoriteSeries
    fields = ("series", "created_at")
    readonly_fields = ("created_at",)
    extra = 0


class FavoriteDriverInline(admin.TabularInline):
    model = FavoriteDriver
    autocomplete_fields = ("driver",)
    extra = 0


class FavoriteConstructorInline(admin.TabularInline):
    model = FavoriteConstructor
    autocomplete_fields = ("constructor",)
    extra = 0


class DashboardBlockInline(admin.TabularInline):
    model = DashboardBlock
    fields = ("kind", "position", "is_visible")
    extra = 0


@admin.register(User)
class UserAdmin(DjangoUserAdmin):
    form = UserChangeForm
    add_form = UserCreationForm
    list_display = ("email", "timezone", "is_staff", "is_active", "date_joined")
    search_fields = ("email",)
    ordering = ("-date_joined",)
    readonly_fields = ("ics_token", "consent_at", "last_login", "date_joined")
    inlines = [FavoriteSeriesInline, FavoriteDriverInline, FavoriteConstructorInline, DashboardBlockInline]

    fieldsets = (
        (None, {"fields": ("email", "password")}),
        ("Profile", {"fields": ("first_name", "timezone", "theme_constructor", "ics_token", "consent_at")}),
        ("Permissions", {"fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")}),
        ("Dates", {"fields": ("last_login", "date_joined")}),
    )
    add_fieldsets = (
        (None, {"classes": ("wide",), "fields": ("email", "password1", "password2")}),
    )
