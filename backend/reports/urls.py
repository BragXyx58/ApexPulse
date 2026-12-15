from django.urls import path

from .views import ReportView

urlpatterns = [
    path("reports/", ReportView.as_view({"get": "list"}), name="reports"),
    path("reports/<int:event_id>/pdf/", ReportView.as_view({"get": "download"}), name="report_pdf"),
]
