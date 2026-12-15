from django.http import FileResponse
from rest_framework import viewsets
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from accounts.permissions import IsPremium
from f1.models import Constructor, Driver

from .models import RaceReport
from .serializers import RaceReportSerializer
from .services import THEMES, ReportService, ReportStyle

MAX_MARKED = 20


def ids(value):
    return [item for item in (value or "").split(",") if item][:MAX_MARKED]


def flag(params, name):
    value = params.get(name, "1")
    if value not in ("0", "1"):
        raise ValidationError({name: "Use 0 or 1."})
    return value == "1"


def report_style(params):
    theme = params.get("theme") or "light"
    if theme not in THEMES:
        raise ValidationError({"theme": "Use light or dark."})
    accent, accent_team = "", params.get("accent") or ""
    if accent_team:
        team = Constructor.objects.filter(jolpica_id=accent_team).exclude(color="").first()
        if team is None:
            raise ValidationError({"accent": "Unknown team."})
        accent = team.color
    drivers = Driver.objects.filter(jolpica_id__in=ids(params.get("drivers"))).values_list("jolpica_id", flat=True)
    teams = Constructor.objects.filter(jolpica_id__in=ids(params.get("teams"))).values_list("jolpica_id", flat=True)
    return ReportStyle(
        theme=theme,
        accent=accent,
        accent_team=accent_team,
        drivers=tuple(sorted(drivers)),
        teams=tuple(sorted(teams)),
        analytics=flag(params, "analytics"),
        dated=flag(params, "date"),
    )


class ReportView(viewsets.ViewSet):
    permission_classes = [IsAuthenticated, IsPremium]
    throttle_scope = "report"

    def get_throttles(self):
        if self.action == "download":
            return [*super().get_throttles(), ScopedRateThrottle()]
        return super().get_throttles()

    def list(self, request):
        reports = RaceReport.objects.filter(status=RaceReport.Status.READY).select_related("event")
        season = request.query_params.get("season")
        if season:
            if not season.isdigit():
                raise ValidationError({"season": "Season must be a year."})
            reports = reports.filter(event__season=int(season))
        return Response(RaceReportSerializer(reports, many=True).data)

    def download(self, request, event_id):
        style = report_style(request.query_params)
        report = (
            RaceReport.objects.filter(event_id=event_id, status=RaceReport.Status.READY).select_related("event").first()
        )
        if report is None or not report.pdf_file:
            raise NotFound()
        if style.is_default:
            try:
                file = report.pdf_file.open("rb")
            except FileNotFoundError:
                raise NotFound() from None
        else:
            file = ReportService().styled(report, style).open("rb")
        return FileResponse(file, as_attachment=True, filename=report.filename, content_type="application/pdf")
