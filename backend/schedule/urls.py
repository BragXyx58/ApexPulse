from django.urls import path

from .views import CalendarViewSet

urlpatterns = [
    path("series/", CalendarViewSet.as_view({"get": "series"}), name="series"),
    path("calendar/", CalendarViewSet.as_view({"get": "list"}), name="calendar"),
    path("events/<int:event_id>/", CalendarViewSet.as_view({"get": "retrieve"}), name="event"),
    path("search/", CalendarViewSet.as_view({"get": "search"}), name="search"),
    path("me/ics/", CalendarViewSet.as_view({"get": "ics_link"}), name="ics_link"),
    path("me/ics/regenerate/", CalendarViewSet.as_view({"post": "regenerate_ics"}), name="ics_regenerate"),
    path("ics/<uuid:token>.ics", CalendarViewSet.as_view({"get": "ics_feed"}), name="ics_feed"),
]
