import json
from datetime import date, datetime, timezone
from decimal import Decimal
from unittest import mock

import requests
from django.conf import settings
from django.core.cache import cache
from django.test import TestCase
from django_celery_beat.models import PeriodicTask

from analytics.models import AnalyticsResult
from f1.models import Driver, Lap, PitStop, SessionInterruption, Stint
from f1.tasks import TELEMETRY_LOCK, sessions_for_telemetry, sync_f1_telemetry
from f1.telemetry import PitStopClassifier, TelemetrySyncService, telemetry_state
from schedule.models import Event, Series, Session, SyncRun

SOURCES = settings.BASE_DIR / "fixtures" / "sources" / "openf1"


def load(name):
    with open(SOURCES / name, encoding="utf-8") as file:
        return json.load(file)


def utc(*args):
    return datetime(*args, tzinfo=timezone.utc)


RACE_START = utc(2026, 11, 1, 20)
PRE_START = load("granichnyy-sluchay-vyezdy-iz-boksov-do-starta.json")
RED_FLAG_PITS = load("granichnyy-sluchay-pit-stopy-pod-krasnym-flagom.json")
RACE_CONTROL = load("granichnyy-sluchay-krasnyy-flag-race-control.json")


class FakeOpenF1:
    def __init__(self, fail=False, laps=True):
        self.fail = fail
        self.with_laps = laps

    def _data(self, name):
        if self.fail:
            raise requests.ConnectionError("timeout")
        return load(name)

    def drivers(self, session_key):
        return self._data("piloty-sessii.json")

    def laps(self, session_key):
        return self._data("krugi-srez-10-12.json") if self.with_laps else []

    def stints(self, session_key):
        return self._data("stinty-shiny.json")

    def pit(self, session_key):
        return PRE_START + RED_FLAG_PITS

    def race_control(self, session_key):
        return RACE_CONTROL


def mexico_race():
    event = Event.objects.create(
        series=Series.objects.get(code="f1"),
        season=2026,
        round=19,
        name="Mexico City Grand Prix",
        start_date=date(2026, 10, 30),
        end_date=date(2026, 11, 1),
        external_id="2026-19",
    )
    for row in load("piloty-sessii.json"):
        Driver.objects.create(
            jolpica_id=row["last_name"].lower(),
            number=row["driver_number"],
            code=row["name_acronym"],
            first_name=row["first_name"],
            last_name=row["last_name"],
        )
    return Session.objects.create(
        event=event,
        type=Session.Type.RACE,
        name="Race",
        start_time=RACE_START,
        external_id="RACE",
        openf1_session_key=11404,
    )


class ClassifierTests(TestCase):
    def setUp(self):
        self.classifier = PitStopClassifier()
        self.interruptions = self.classifier.interruptions(RACE_CONTROL)

    def kinds(self, pits):
        return [self.classifier.classify(pit, RACE_START, self.interruptions) for pit in pits]

    def test_safety_car_then_red_flag(self):
        found = [(i.kind, i.lap, i.started_at, i.ended_at) for i in self.interruptions]
        self.assertEqual(
            found,
            [
                ("SAFETY_CAR", 44, utc(2026, 11, 1, 21, 4, 6), utc(2026, 11, 1, 21, 6, 2)),
                ("RED_FLAG", 45, utc(2026, 11, 1, 21, 6, 2), utc(2026, 11, 1, 21, 45, 0, 156000)),
            ],
        )

    def test_track_clear_does_not_end_red_flag(self):
        red = self.interruptions[1]
        self.assertGreater(red.ended_at, utc(2026, 11, 1, 21, 8, 4))

    def test_pit_exits_before_start_are_dropped(self):
        self.assertEqual(self.kinds(PRE_START), [None] * 9)

    def test_stops_under_safety_car_are_regular(self):
        before_red = [pit for pit in RED_FLAG_PITS if pit["date"] < "2026-11-01T21:06:10"]
        self.assertEqual([pit["driver_number"] for pit in before_red], [44, 63, 81, 10])
        self.assertEqual(self.kinds(before_red), ["REGULAR"] * 4)

    def test_gasly_entered_just_before_red_flag(self):
        gasly = next(pit for pit in RED_FLAG_PITS if pit["driver_number"] == 10 and pit["lap_number"] == 44)
        self.assertEqual(self.kinds([gasly]), ["REGULAR"])

    def test_stops_during_red_flag(self):
        kinds = self.kinds(RED_FLAG_PITS)
        self.assertEqual(kinds.count("RED_FLAG"), 24)
        self.assertEqual(kinds.count("REGULAR"), 4)

    def test_open_red_flag_counts_until_the_end(self):
        open_red = PitStopClassifier().interruptions(
            [row for row in RACE_CONTROL if row["date"] < "2026-11-01T21:30:00"]
        )
        self.assertIsNone(open_red[-1].ended_at)
        late = {"date": "2026-11-01T21:45:05+00:00", "pit_duration": 2314.9}
        self.assertEqual(self.classifier.classify(late, RACE_START, open_red), "RED_FLAG")

    def test_chequered_flag_is_not_a_red_flag(self):
        finish = [
            ("2026-11-01T22:05:02+00:00", 59, "SafetyCar", "SAFETY CAR DEPLOYED"),
            ("2026-11-01T22:23:53+00:00", 71, "Flag", "CHEQUERED FLAG"),
            ("2026-11-01T22:23:54+00:00", 71, "SessionStatus", "SESSION FINISHED"),
        ]
        finish = [dict(zip(("date", "lap_number", "category", "message"), row)) for row in finish]
        found = [(i.kind, i.ended_at) for i in PitStopClassifier().interruptions(finish)]
        self.assertEqual(found, [("SAFETY_CAR", utc(2026, 11, 1, 22, 23, 53))])

    def test_red_flag_infringement_is_not_a_red_flag(self):
        rows = [
            ("2026-09-26T15:12:00+00:00", 68, "SessionStatus", "SESSION STARTED"),
            ("2026-09-26T15:19:35+00:00", 73, "Other", "INCIDENT INVOLVING CAR 6 (HAD) NOTED - RED FLAG INFRINGEMENT"),
            ("2026-09-26T15:26:43+00:00", 78, "Flag", "CHEQUERED FLAG"),
        ]
        rows = [dict(zip(("date", "lap_number", "category", "message"), row)) for row in rows]
        self.assertEqual(PitStopClassifier().interruptions(rows), [])

    def test_vsc_window(self):
        rows = [
            {"date": "2026-11-01T20:12:05+00:00", "lap_number": 7, "category": "SafetyCar", "message": "VSC DEPLOYED"},
            {"date": "2026-11-01T20:14:42+00:00", "lap_number": 8, "category": "SafetyCar", "message": "VSC ENDING"},
        ]
        vsc = PitStopClassifier().interruptions(rows)[0]
        self.assertEqual((vsc.kind, vsc.lap, vsc.ended_at), ("VSC", 7, utc(2026, 11, 1, 20, 14, 42)))


class TelemetrySyncTests(TestCase):
    def setUp(self):
        self.session = mexico_race()

    def sync(self, openf1=None):
        return TelemetrySyncService(openf1=openf1 or FakeOpenF1()).sync_session(self.session)

    def test_laps(self):
        run = self.sync()
        self.assertEqual((run.source, run.status), (SyncRun.Source.OPENF1, SyncRun.Status.OK))
        lap = Lap.objects.get(session=self.session, driver__code="NOR", lap_number=10)
        sectors = (lap.sector1_ms, lap.sector2_ms, lap.sector3_ms)
        self.assertEqual((lap.lap_time_ms, *sectors), (80887, 27916, 32245, 20726))
        self.assertFalse(lap.is_pit_out_lap)
        self.assertEqual(Lap.objects.count(), 3)

    def test_stints(self):
        self.sync()
        stints = list(Stint.objects.filter(driver__code="NOR").values_list("compound", "lap_start", "lap_end"))
        self.assertEqual(stints, [("SOFT", 1, 39), ("MEDIUM", 40, 45), ("SOFT", 46, 71)])

    def test_pit_stops(self):
        self.sync()
        self.assertEqual(PitStop.objects.count(), 28)
        self.assertEqual(PitStop.objects.filter(kind=PitStop.Kind.RED_FLAG).count(), 24)
        hamilton = PitStop.objects.get(driver__code="HAM", lap=44)
        self.assertEqual((hamilton.kind, hamilton.duration_s), ("REGULAR", Decimal("23.80")))
        self.assertEqual(hamilton.pit_in_at, utc(2026, 11, 1, 21, 4, 20, 536000))

    def test_race_started_earlier_than_scheduled(self):
        moved = FakeOpenF1()
        moved.race_control = lambda session_key: [{"date": "2026-11-01T17:04:02+00:00", "message": "SESSION STARTED"}]
        moved.pit = lambda session_key: [
            {"date": "2026-11-01T17:14:40+00:00", "driver_number": 3, "lap_number": 6, "pit_duration": 22.547}
        ]
        self.sync(moved)
        self.assertEqual(list(PitStop.objects.values_list("driver__code", "kind")), [("VER", "REGULAR")])

    def test_interruptions_saved(self):
        self.sync()
        kinds = list(SessionInterruption.objects.filter(session=self.session).values_list("kind", flat=True))
        self.assertEqual(kinds, ["SAFETY_CAR", "RED_FLAG"])

    def test_second_run_changes_nothing(self):
        self.sync()
        run = self.sync()
        self.assertEqual((run.created_count, run.updated_count), (0, 0))

    def test_old_interruption_removed_when_race_had_none(self):
        self.sync()
        calm = FakeOpenF1()
        calm.race_control = lambda session_key: [{"date": "2026-11-01T22:23:53+00:00", "message": "CHEQUERED FLAG"}]
        self.sync(calm)
        self.assertFalse(SessionInterruption.objects.exists())
        self.assertEqual(PitStop.objects.filter(kind=PitStop.Kind.RED_FLAG).count(), 0)

    def test_empty_answer_keeps_data(self):
        self.sync()
        empty = FakeOpenF1()
        empty.race_control = lambda session_key: []
        empty.pit = lambda session_key: []
        self.sync(empty)
        self.assertEqual(SessionInterruption.objects.count(), 2)
        self.assertEqual(PitStop.objects.count(), 28)

    def test_openf1_down(self):
        run = self.sync(FakeOpenF1(fail=True))
        self.assertEqual(run.status, SyncRun.Status.ERROR)
        self.assertFalse(Lap.objects.exists())

    def test_no_laps_yet_is_partial(self):
        run = self.sync(FakeOpenF1(laps=False))
        self.assertEqual(run.status, SyncRun.Status.PARTIAL)

    def test_tyres_not_published_yet(self):
        late = FakeOpenF1()
        late.stints = lambda session_key: [{**row, "compound": None} for row in load("stinty-shiny.json")[:1]]
        run = self.sync(late)
        self.assertEqual(run.status, SyncRun.Status.PARTIAL)
        self.assertEqual(run.message, "OpenF1 has no tyre compound for 1 stints yet")
        self.assertEqual(Stint.objects.get().compound, "")

    def test_new_data_clears_cached_charts(self):
        for kind in [AnalyticsResult.Kind.PACE, AnalyticsResult.Kind.WEATHER]:
            AnalyticsResult.objects.create(session=self.session, kind=kind, params_hash=kind, data={})
        self.sync()
        kinds = AnalyticsResult.objects.values_list("kind", flat=True).distinct()
        self.assertEqual(sorted(kinds), ["RACE_CONTROL", "WEATHER"])

    def test_session_without_key(self):
        self.session.openf1_session_key = None
        run = self.sync()
        self.assertEqual(run.status, SyncRun.Status.ERROR)

    def test_state(self):
        late_2026 = datetime(2026, 12, 7, tzinfo=timezone.utc)
        self.assertEqual(telemetry_state(self.session, late_2026), "pending")
        self.assertEqual(telemetry_state(self.session, datetime(2027, 3, 1, tzinfo=timezone.utc)), "missing")
        self.sync()
        self.assertEqual(telemetry_state(self.session, late_2026), "ready")


class TelemetryTaskTests(TestCase):
    def setUp(self):
        self.session = mexico_race()

    def test_nightly_task_created(self):
        task = PeriodicTask.objects.get(task="f1.tasks.sync_f1_telemetry")
        self.assertEqual((task.crontab.hour, task.crontab.minute), ("4", "40"))

    def test_waits_a_few_hours_after_the_race(self):
        self.assertEqual(sessions_for_telemetry(utc(2026, 11, 1, 22)), [])
        self.assertEqual(sessions_for_telemetry(utc(2026, 11, 2, 4, 40)), [self.session])

    def test_synced_race_is_skipped(self):
        TelemetrySyncService(openf1=FakeOpenF1()).sync_session(self.session)
        self.assertEqual(sessions_for_telemetry(utc(2026, 11, 2, 4, 40)), [])

    def test_partial_race_is_synced_again(self):
        TelemetrySyncService(openf1=FakeOpenF1(laps=False)).sync_session(self.session)
        self.assertEqual(sessions_for_telemetry(utc(2026, 11, 2, 4, 40)), [self.session])

    def test_missing_tyres_are_retried_for_a_few_days(self):
        late = FakeOpenF1()
        late.stints = lambda session_key: [{**row, "compound": None} for row in load("stinty-shiny.json")]
        TelemetrySyncService(openf1=late).sync_session(self.session)
        self.assertEqual(sessions_for_telemetry(utc(2026, 11, 3, 4, 40)), [self.session])
        self.assertEqual(sessions_for_telemetry(utc(2026, 11, 6, 4, 40)), [])

    def test_qualifying_is_not_synced(self):
        self.session.type = Session.Type.QUALIFYING
        self.session.save()
        self.assertEqual(sessions_for_telemetry(utc(2026, 11, 2, 4, 40)), [])

    def test_task_runs_service(self):
        run = SyncRun(status=SyncRun.Status.OK, created_count=60, updated_count=0)
        with mock.patch("f1.tasks.timezone.now", return_value=utc(2026, 11, 2, 4, 40)):
            with mock.patch("f1.tasks.TelemetrySyncService.sync_session", return_value=run) as sync_session:
                result = sync_f1_telemetry()
        sync_session.assert_called_once_with(self.session)
        self.assertEqual(result, "f1 telemetry: r19 RACE OK, created 60, updated 0")
        self.assertIsNone(cache.get(TELEMETRY_LOCK))

    def test_second_run_waits_for_the_first(self):
        cache.add(TELEMETRY_LOCK, True)
        self.addCleanup(cache.delete, TELEMETRY_LOCK)
        self.assertEqual(sync_f1_telemetry(), "f1 telemetry: already running")
