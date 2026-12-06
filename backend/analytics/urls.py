from django.urls import path

from .views import F1AnalyticsView

urlpatterns = [
    path("f1/sessions/<int:session_id>/pace/", F1AnalyticsView.as_view({"get": "pace"}), name="f1_pace"),
    path("f1/sessions/<int:session_id>/telemetry/", F1AnalyticsView.as_view({"get": "telemetry"}), name="f1_telemetry"),
    path("f1/sessions/<int:session_id>/strategy/", F1AnalyticsView.as_view({"get": "strategy"}), name="f1_strategy"),
    path("f1/sessions/<int:session_id>/overview/", F1AnalyticsView.as_view({"get": "overview"}), name="f1_overview"),
]
