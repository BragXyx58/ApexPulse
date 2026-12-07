import json
from datetime import timedelta
from decimal import Decimal
from unittest import mock

import requests
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from analytics.models import AnalyticsResult
from analytics.services import AnalyticsService, merge_stints
from analytics.tasks import compute_analytics, state_key
from billing.models import Plan, Subscription
from f1.models import Lap, Stint
from f1.services import F1ResultsSyncService
from f1.telemetry import TelemetrySyncService
from f1.tests.test_sync import FakeJolpica, FakeOpenF1, mexico
from f1.tests.test_telemetry import FakeOpenF1 as FakeTelemetry
from schedule.models import Session

User = get_user_model()

LOCAL_CACHE = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
SOURCES = settings.BASE_DIR / "fixtures" / "sources" / "openf1"
TOP_THREE = ["max_verstappen", "hamilton", "antonelli"]


def load(name):
    with open(SOURCES / name, encoding="utf-8") as file:
        return json.load(file)


class FakeAnalyticsOpenF1:
    def __init__(self):
        self.car_data_calls = []

    def drivers(self, session_key):
        return load("piloty-sessii.json")

    def car_data(self, session_key, driver, start, end):
        self.car_data_calls.append((driver, start, end))
        return [
            {"date": (start + timedelta(seconds=t)).isoformat(), "speed": speed, "throttle": 100, "n_gear": 7}
            for t, speed in [(0.5, 288), (0.25, 280), (1.0, 296)]
        ]

    def weather(self, session_key):
        return load("pogoda.json")


@override_settings(CACHES=LOCAL_CACHE)
class AnalyticsTestCase(APITestCase):
    @classmethod
    def setUpTestData(cls):
        event = mexico()
        F1ResultsSyncService(jolpica=FakeJolpica(), openf1=FakeOpenF1()).sync_event(event)
        cls.race = event.sessions.get(type=Session.Type.RACE)
        TelemetrySyncService(openf1=FakeTelemetry()).sync_session(cls.race)
        cls.qualifying = event.sessions.get(type=Session.Type.QUALIFYING)
        cls.free = User.objects.create_user(email="free@example.com", password="Verstappen33!")
        cls.premium = User.objects.create_user(email="premium@example.com", password="Verstappen33!")
        Subscription.objects.create(
            user=cls.premium,
            plan=Plan.objects.get(code="premium_monthly"),
            next_charge_at=timezone.now() + timedelta(days=20),
        )

    def setUp(self):
        cache.clear()
        self.client.force_authenticate(self.premium)
        patcher = mock.patch("analytics.views.compute_analytics.delay")
        self.delay = patcher.start()
        self.addCleanup(patcher.stop)

    def get(self, name, session=None, **params):
        return self.client.get(f"/api/f1/sessions/{(session or self.race).pk}/{name}/", params)

    def compute(self, kind, params, openf1=None):
        return AnalyticsService(openf1=openf1 or FakeAnalyticsOpenF1()).compute(self.race, kind, params)


class AccessTests(AnalyticsTestCase):
    def test_guest(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.get("pace").status_code, 401)

    def test_free_account(self):
        self.client.force_authenticate(self.free)
        response = self.get("strategy")
        self.assertEqual(response.status_code, 403)
        self.assertEqual((response.data["code"], response.data["pricing_url"]), ("premium_required", "/pricing"))

    def test_cancelled_subscription_works_until_paid_date(self):
        self.premium.subscriptions.update(status=Subscription.Status.CANCELLED)
        self.assertEqual(self.get("strategy").status_code, 200)

    def test_only_races_and_sprints(self):
        self.assertEqual(self.get("pace", session=self.qualifying).status_code, 404)

    def test_past_race_without_laps(self):
        self.race.event.season = 2025
        self.race.event.save()
        Lap.objects.filter(session=self.race).delete()
        response = self.get("strategy")
        self.assertEqual((response.status_code, response.data["code"]), (404, "no_telemetry"))
        self.delay.assert_not_called()


class PaceTests(AnalyticsTestCase):
    def test_pending_then_ready(self):
        response = self.get("pace")
        self.assertEqual((response.status_code, response.data["status"]), (202, "pending"))
        self.delay.assert_called_once_with(self.race.pk, "PACE", {"drivers": TOP_THREE})
        self.get("pace")
        self.assertEqual(self.delay.call_count, 1)

        self.compute("PACE", {"drivers": TOP_THREE})
        data = self.get("pace").data
        self.assertEqual(data["status"], "ready")
        self.assertEqual([d["driver"]["code"] for d in data["data"]["drivers"]], ["VER", "HAM", "ANT"])

    def test_lap_times_and_zones(self):
        self.compute("PACE", {"drivers": ["norris"]})
        data = self.get("pace", drivers="norris").data["data"]
        norris = data["drivers"][0]
        self.assertEqual((norris["times"][9], norris["constructor"]["id"]), (80887, "mclaren"))
        self.assertEqual(len(data["laps"]), 12)
        zones = [(zone["kind"], zone["from_lap"]) for zone in data["zones"]]
        self.assertEqual(zones, [("SAFETY_CAR", 44), ("RED_FLAG", 45)])

    def test_up_to_three_drivers(self):
        response = self.get("pace", drivers="max_verstappen,hamilton,antonelli,norris")
        self.assertEqual((response.status_code, list(response.data["fields"])), (400, ["drivers"]))

    def test_unknown_driver(self):
        self.assertEqual(self.get("pace", drivers="senna").status_code, 400)

    def test_source_was_down(self):
        cache.set(state_key(self.race.pk, "PACE", {"drivers": TOP_THREE}), "failed")
        response = self.get("pace")
        self.assertEqual((response.status_code, response.data["code"]), (503, "analytics_unavailable"))
        self.delay.assert_not_called()


class TelemetryTests(AnalyticsTestCase):
    def test_fastest_lap_by_default(self):
        self.get("telemetry", drivers="norris")
        fastest = Lap.objects.filter(session=self.race, driver__code="NOR").order_by("lap_time_ms").first()
        params = {"drivers": ["norris"], "lap": fastest.lap_number}
        self.delay.assert_called_once_with(self.race.pk, "TELEMETRY", params)

    def test_points_from_lap_start(self):
        openf1 = FakeAnalyticsOpenF1()
        self.compute("TELEMETRY", {"drivers": ["norris"], "lap": 10}, openf1)
        data = self.get("telemetry", drivers="norris", lap=10).data["data"]
        points = data["drivers"][0]["points"]
        self.assertEqual([(p["t"], p["speed"]) for p in points], [(0.25, 280), (0.5, 288), (1.0, 296)])
        driver, start, end = openf1.car_data_calls[0]
        self.assertEqual((driver, end - start), (1, timedelta(milliseconds=80887)))

    def test_two_drivers_at_most(self):
        self.assertEqual(self.get("telemetry", drivers="max_verstappen,hamilton,norris").status_code, 400)

    def test_bad_lap(self):
        self.assertEqual(self.get("telemetry", drivers="norris", lap="last").status_code, 400)


class StrategyTests(AnalyticsTestCase):
    def test_red_flag_stops_apart(self):
        rows = self.get("strategy").data["drivers"]
        red = [stop for row in rows for stop in row["red_flag_stops"]]
        self.assertEqual((sum(s["parked"] for s in red), sum(not s["parked"] for s in red)), (19, 5))
        self.assertEqual(sum(len(row["pit_stops"]) for row in rows), 4)

    def test_tyre_change_under_red_flag(self):
        rows = self.get("strategy").data["drivers"]
        norris = next(row for row in rows if row["driver"]["code"] == "NOR")
        self.assertEqual([s["compound"] for s in norris["stints"]], ["SOFT", "MEDIUM", "SOFT"])
        stop = {"lap": 45, "duration_s": Decimal("2312.40"), "parked": True, "tyre_change": True}
        self.assertEqual(norris["red_flag_stops"], [stop])

    def test_split_stint_merged(self):
        albon = [
            Stint(stint_number=3, compound="MEDIUM", lap_start=42, lap_end=44, tyre_age_at_start=0),
            Stint(stint_number=4, compound="SOFT", lap_start=45, lap_end=45, tyre_age_at_start=4),
            Stint(stint_number=5, compound="SOFT", lap_start=46, lap_end=71, tyre_age_at_start=5),
        ]
        stints = [(s["number"], s["compound"], s["lap_start"], s["lap_end"]) for s in merge_stints(albon)]
        self.assertEqual(stints, [(1, "MEDIUM", 42, 44), (2, "SOFT", 45, 71)])

    def test_new_set_not_merged(self):
        hamilton = [
            Stint(stint_number=3, compound="SOFT", lap_start=45, lap_end=45, tyre_age_at_start=3),
            Stint(stint_number=4, compound="SOFT", lap_start=46, lap_end=71, tyre_age_at_start=3),
        ]
        self.assertEqual(len(merge_stints(hamilton)), 2)


class OverviewTests(AnalyticsTestCase):
    def test_waits_for_weather(self):
        self.assertEqual(self.get("overview").status_code, 202)
        self.delay.assert_called_once_with(self.race.pk, "WEATHER", {})

    def test_ready(self):
        self.compute("WEATHER", {})
        data = self.get("overview").data
        numbers = data["numbers"]
        self.assertEqual((numbers["winner"]["code"], numbers["fastest_lap"]["driver"]["code"]), ("VER", "HAM"))
        self.assertIn("lap", numbers["fastest_lap"])
        self.assertEqual((numbers["safety_cars"], numbers["red_flags"], numbers["retirements"]), (1, 1, 5))
        verstappen = data["start_finish"][0]
        self.assertEqual((verstappen["grid"], verstappen["position"], verstappen["gained"]), (5, 1, 4))
        self.assertFalse(data["weather"]["rain"])
        self.assertLessEqual(len(data["weather"]["points"]), 70)
        self.assertLess(data["weather"]["air"]["min"], data["weather"]["air"]["max"])
        self.assertGreater(data["weather"]["track"]["min"], 0)


class TaskTests(AnalyticsTestCase):
    def test_result_saved_and_state_cleared(self):
        key = state_key(self.race.pk, "WEATHER", {})
        cache.set(key, "pending")
        with mock.patch("analytics.tasks.AnalyticsService", lambda: AnalyticsService(openf1=FakeAnalyticsOpenF1())):
            self.assertEqual(compute_analytics(self.race.pk, "WEATHER", {}), "WEATHER: ready")
        self.assertIsNone(cache.get(key))
        self.assertTrue(AnalyticsResult.objects.filter(session=self.race, kind="WEATHER").exists())

    def test_source_down_marks_failed(self):
        with mock.patch("analytics.tasks.AnalyticsService.compute", side_effect=requests.ConnectionError("timeout")):
            compute_analytics(self.race.pk, "WEATHER", {})
        self.assertEqual(cache.get(state_key(self.race.pk, "WEATHER", {})), "failed")
