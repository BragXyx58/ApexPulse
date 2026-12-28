from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("accounts.urls")),
    path("api/", include("schedule.urls")),
    path("api/", include("f1.urls")),
    path("api/", include("analytics.urls")),
    path("api/", include("billing.urls")),
    path("api/", include("reports.urls")),
    path("api/", include("notifications.urls")),
]
