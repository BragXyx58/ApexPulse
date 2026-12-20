import io
import shutil
import tempfile
from datetime import timedelta
from pathlib import Path
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.management import CommandError, call_command
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient, APITestCase

from billing.models import Plan, Subscription
from f1.models import ConstructorStanding, DriverStanding, SessionResult
from f1.services import F1ResultsSyncService
from f1.telemetry import TelemetrySyncService
from f1.tests.test_sync import FakeJolpica, FakeOpenF1, mexico
from f1.tests.test_telemetry import FakeOpenF1 as FakeTelemetry
from schedule.models import Event, Series, Session, SyncRun

from .models import RaceReport
from .services import ReportError, ReportService, ReportStyle
from .tasks import build_race_reports, events_to_report

User = get_user_model()

LOCAL_CACHE = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
PRIVATE = tempfile.mkdtemp(prefix="apexpulse-reports-")
PASSWORD = "Verstappen33!"


def tearDownModule():
    shutil.rmtree(PRIVATE, ignore_errors=True)


def synced_mexico():
    event = mexico()
    F1ResultsSyncService(jolpica=FakeJolpica(), openf1=FakeOpenF1()).sync_event(event)
    return event


def pdf_files():
    return [path for path in Path(PRIVATE).rglob("*.pdf")]


@override_settings(REPORTS_ROOT=PRIVATE, CACHES=LOCAL_CACHE)
class ReportServiceTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.event = synced_mexico()

    def setUp(self):
        shutil.rmtree(PRIVATE, ignore_errors=True)

    def test_page_has_results_standings_and_charts(self):
        html = ReportService().render(self.event, timezone.now())
        self.assertIn("Mexico City Grand Prix", html)
        self.assertIn("Round 19", html)
        self.assertIn("Race classification", html)
        self.assertIn("Championship after round 19", html)
        self.assertEqual(html.count("data:image/svg+xml;base64,"), 3)
        self.assertNotIn('class="marked"', html)
        self.assertNotIn("Race analysis", html)

    def test_full_championship(self):
        context = ReportService().build_context(self.event, timezone.now())
        self.assertEqual(len(context["drivers"]), DriverStanding.objects.filter(event=self.event).count())
        self.assertEqual(len(context["constructors"]), ConstructorStanding.objects.filter(event=self.event).count())

    def test_style_marks_favourites(self):
        winner = SessionResult.objects.get(session__event=self.event, session__type="RACE", position=1)
        style = ReportStyle(theme="dark", accent="#ff8000", drivers=(winner.driver.jolpica_id,))
        context = ReportService().build_context(self.event, timezone.now(), style)
        self.assertEqual(context["c"]["page"], "#0f1115")
        self.assertEqual(context["c"]["accent"], "#ff8000")
        self.assertTrue(context["results"][0]["marked"])
        self.assertFalse(context["results"][1]["marked"])

    def test_build_saves_pdf(self):
        report = ReportService().generate(self.event)
        with report.pdf_file.open("rb") as file:
            content = file.read()
        self.assertTrue(content.startswith(b"%PDF"))
        self.assertEqual(report.size, len(content))
        self.assertEqual(report.filename, "apexpulse-2026-r19-mexico-city-grand-prix.pdf")
        self.assertTrue(report.pdf_file.name.startswith("2026/r19-"))
        self.assertEqual((report.status, report.error), ("READY", ""))

    def test_build_again_replaces_the_file(self):
        first = ReportService().generate(self.event)
        second = ReportService().generate(self.event)
        self.assertEqual(first.pk, second.pk)
        self.assertEqual(RaceReport.objects.count(), 1)
        self.assertEqual(len(pdf_files()), 1)

    def test_event_without_results(self):
        event = Event.objects.create(
            series=Series.objects.get(code="f1"),
            season=2026,
            round=20,
            name="United States Grand Prix",
            start_date=self.event.start_date + timedelta(days=7),
            end_date=self.event.end_date + timedelta(days=7),
        )
        with self.assertRaises(ReportError):
            ReportService().generate(event)
        self.assertFalse(RaceReport.objects.filter(event=event).exists())


@override_settings(REPORTS_ROOT=PRIVATE, CACHES=LOCAL_CACHE)
class ReportAnalysisTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.event = synced_mexico()
        race = cls.event.sessions.get(type=Session.Type.RACE)
        TelemetrySyncService(openf1=FakeTelemetry()).sync_session(race)

    def test_analysis_page(self):
        html = ReportService().render(self.event, timezone.now())
        self.assertIn("Race analysis", html)
        self.assertIn("Tyre strategy", html)
        self.assertGreaterEqual(html.count("data:image/svg+xml;base64,"), 4)

    def test_analysis_can_be_left_out(self):
        html = ReportService().render(self.event, timezone.now(), ReportStyle(analytics=False))
        self.assertNotIn("Race analysis", html)

    def test_date_can_be_left_out(self):
        now = timezone.now()
        self.assertIn("Race report ·", ReportService().render(self.event, now))
        self.assertNotIn("Race report ·", ReportService().render(self.event, now, ReportStyle(dated=False)))


@override_settings(REPORTS_ROOT=PRIVATE, CACHES=LOCAL_CACHE)
class ReportTaskTests(TestCase):
    def setUp(self):
        cache.clear()
        shutil.rmtree(PRIVATE, ignore_errors=True)
        self.event = synced_mexico()

    def test_new_results_get_a_report(self):
        self.assertEqual(events_to_report(), [self.event])
        self.assertIn("2026 r19", build_race_reports())
        self.assertTrue(RaceReport.objects.filter(event=self.event).exists())
        self.assertEqual(events_to_report(), [])
        self.assertEqual(build_race_reports(), "race reports: nothing to build")

    def test_report_is_rebuilt_after_a_new_sync(self):
        ReportService().generate(self.event)
        later = timezone.now() + timedelta(minutes=5)
        SyncRun.objects.create(
            source=SyncRun.Source.JOLPICA,
            task="sync_f1_results 2026 r19",
            status=SyncRun.Status.OK,
            started_at=later,
            finished_at=later,
        )
        self.assertEqual(events_to_report(), [self.event])

    def test_force_rebuilds_ready_reports(self):
        ReportService().generate(self.event)
        self.assertEqual(events_to_report(force=True), [self.event])

    def test_older_seasons_wait_for_the_command(self):
        self.assertEqual(events_to_report(2025), [])

    def test_failed_report_is_recorded(self):
        with mock.patch.object(ReportService, "render_pdf", side_effect=RuntimeError("fonts are missing")):
            with self.assertLogs("reports.tasks", level="ERROR"):
                self.assertIn("2026 r19 failed", build_race_reports())
        report = RaceReport.objects.get(event=self.event)
        self.assertEqual((report.status, report.error), ("FAILED", "fonts are missing"))
        self.assertEqual(events_to_report(), [])

    def test_failed_report_is_not_listed(self):
        ReportService().fail(self.event, "broken")
        user = User.objects.create_user(email="p@example.com", password=PASSWORD)
        Subscription.objects.create(
            user=user,
            plan=Plan.objects.get(code="premium_monthly"),
            status=Subscription.Status.ACTIVE,
            next_charge_at=timezone.now() + timedelta(days=20),
        )
        client = APIClient()
        client.force_authenticate(user)
        self.assertEqual(client.get("/api/reports/").data, [])
        self.assertEqual(client.get(f"/api/reports/{self.event.pk}/pdf/").status_code, 404)

    def test_task_is_not_run_twice_at_once(self):
        cache.add("build_race_reports:running", True)
        self.assertEqual(build_race_reports(), "race reports: already running")
        self.assertFalse(RaceReport.objects.exists())

    def test_command(self):
        call_command("build_reports", event=self.event.pk, stdout=io.StringIO())
        self.assertTrue(RaceReport.objects.filter(event=self.event).exists())

    def test_command_unknown_event(self):
        with self.assertRaises(CommandError):
            call_command("build_reports", event=999999, stdout=io.StringIO())

    def test_command_goes_on_after_a_failure(self):
        errors = io.StringIO()
        with mock.patch.object(ReportService, "generate", side_effect=ReportError("No race results yet.")):
            call_command("build_reports", stdout=io.StringIO(), stderr=errors)
        self.assertIn("No race results yet.", errors.getvalue())


@override_settings(REPORTS_ROOT=PRIVATE, CACHES=LOCAL_CACHE)
class ReportApiTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.event = synced_mexico()
        cls.free = User.objects.create_user(email="free@example.com", password=PASSWORD)
        cls.premium = User.objects.create_user(email="premium@example.com", password=PASSWORD)
        Subscription.objects.create(
            user=cls.premium,
            plan=Plan.objects.get(code="premium_monthly"),
            status=Subscription.Status.ACTIVE,
            next_charge_at=timezone.now() + timedelta(days=20),
        )

    def setUp(self):
        cache.clear()
        shutil.rmtree(PRIVATE, ignore_errors=True)
        self.report = ReportService().generate(self.event)
        self.client.force_authenticate(self.premium)

    def test_guest(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get("/api/reports/").status_code, 401)
        self.assertEqual(self.client.get(f"/api/reports/{self.event.pk}/pdf/").status_code, 401)

    def test_free_user(self):
        self.client.force_authenticate(self.free)
        for url in ["/api/reports/", f"/api/reports/{self.event.pk}/pdf/"]:
            response = self.client.get(url)
            self.assertEqual(response.status_code, 403)
            self.assertEqual(response.data["code"], "premium_required")

    def test_list(self):
        response = self.client.get("/api/reports/")
        self.assertEqual(response.status_code, 200)
        [report] = response.data
        self.assertEqual(report["event"]["round"], 19)
        self.assertEqual(report["pdf_url"], f"/reports/{self.event.pk}/pdf/")
        self.assertEqual(report["size"], self.report.size)

    def test_list_by_season(self):
        self.assertEqual(len(self.client.get("/api/reports/", {"season": 2026}).data), 1)
        self.assertEqual(self.client.get("/api/reports/", {"season": 2025}).data, [])
        self.assertEqual(self.client.get("/api/reports/", {"season": "last"}).status_code, 400)

    def test_download(self):
        response = self.client.get(f"/api/reports/{self.event.pk}/pdf/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "application/pdf")
        filename = "apexpulse-2026-r19-mexico-city-grand-prix.pdf"
        self.assertIn(f'attachment; filename="{filename}"', response["Content-Disposition"])
        self.assertTrue(b"".join(response.streaming_content).startswith(b"%PDF"))

    def test_no_report_yet(self):
        self.assertEqual(self.client.get(f"/api/reports/{self.event.pk + 100}/pdf/").status_code, 404)

    def test_file_is_gone(self):
        self.report.pdf_file.storage.delete(self.report.pdf_file.name)
        self.assertEqual(self.client.get(f"/api/reports/{self.event.pk}/pdf/").status_code, 404)

    def styled(self, **params):
        return self.client.get(f"/api/reports/{self.event.pk}/pdf/", params)

    def test_styled_report(self):
        team = SessionResult.objects.filter(session__event=self.event).select_related("constructor").first().constructor
        response = self.styled(theme="dark", accent=team.jolpica_id, teams=team.jolpica_id)
        self.assertEqual(response.status_code, 200)
        content = b"".join(response.streaming_content)
        self.assertTrue(content.startswith(b"%PDF"))
        self.assertEqual(len(list(Path(PRIVATE, "styled", str(self.event.pk)).glob("*.pdf"))), 1)

    def test_styled_report_is_cached(self):
        self.styled(theme="dark")
        folder = Path(PRIVATE, "styled", str(self.event.pk))
        [first] = folder.glob("*.pdf")
        made = first.stat().st_mtime_ns
        self.styled(theme="dark")
        self.assertEqual([path.stat().st_mtime_ns for path in folder.glob("*.pdf")], [made])

    def test_default_style_is_the_stored_file(self):
        self.styled(theme="light")
        self.assertFalse(Path(PRIVATE, "styled", str(self.event.pk)).exists())

    def test_rebuild_drops_styled_copies(self):
        self.styled(theme="dark")
        ReportService().generate(self.event)
        self.assertEqual(list(Path(PRIVATE, "styled", str(self.event.pk)).glob("*.pdf")), [])

    def test_bad_style(self):
        self.assertEqual(self.styled(theme="pink").status_code, 400)
        self.assertEqual(self.styled(analytics="yes").status_code, 400)
        self.assertEqual(self.styled(accent="no_such_team").status_code, 400)

    def test_dashboard_links_the_report(self):
        data = {block["kind"]: block for block in self.client.get("/api/me/dashboard/").data["blocks"]}
        self.assertEqual(data["LATEST_REPORT"]["data"]["pdf_url"], f"/reports/{self.event.pk}/pdf/")
