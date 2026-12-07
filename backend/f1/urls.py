from django.urls import path

from .views import F1DataView

urlpatterns = [
    path("f1/events/<int:event_id>/results/", F1DataView.as_view({"get": "results"}), name="f1_results"),
    path("f1/events/<int:event_id>/race-control/", F1DataView.as_view({"get": "race_control"}), name="f1_race_control"),
    path("f1/standings/<str:kind>/", F1DataView.as_view({"get": "standings"}), name="f1_standings"),
    path("f1/seasons/", F1DataView.as_view({"get": "seasons"}), name="f1_seasons"),
    path("f1/seasons/<int:season>/events/", F1DataView.as_view({"get": "season_events"}), name="f1_season_events"),
    path("f1/drivers/", F1DataView.as_view({"get": "drivers"}), name="f1_drivers"),
    path("f1/drivers/<str:driver_id>/", F1DataView.as_view({"get": "driver"}), name="f1_driver"),
    path("f1/constructors/", F1DataView.as_view({"get": "constructors"}), name="f1_constructors"),
    path("f1/constructors/<str:team_id>/", F1DataView.as_view({"get": "constructor"}), name="f1_constructor"),
]
