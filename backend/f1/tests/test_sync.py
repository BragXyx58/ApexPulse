import json
from datetime import date, datetime, timezone
from decimal import Decimal
from unittest import mock

import requests
from django.conf import settings
from django.core.cache import cache
from django.test import SimpleTestCase, TestCase
from django_celery_beat.models import PeriodicTask

from f1.models import Constructor, ConstructorStanding, Driver, DriverSeason, DriverStanding, SessionResult
from f1.services import F1ResultsSyncService, format_lap, lap_ms
from f1.tasks import LOCK, events_to_sync, sync_f1_results
from schedule.clients import OpenF1Client
from schedule.models import Event, Series, Session, SyncRun

SOURCES = settings.BASE_DIR / "fixtures" / "sources"


def load(name):
    with open(SOURCES / name, encoding="utf-8") as file:
        return json.load(file)


def utc(*args):
    return datetime(*args, tzinfo=timezone.utc)


EMPTY_RACES = {"MRData": {"RaceTable": {"Races": []}}}
EMPTY_STANDINGS = {"MRData": {"StandingsTable": {"StandingsLists": []}}}


class FakeJolpica:
    def __init__(self, fail=False):
        self.fail = fail
        self.calls = []

    def results(self, season, round, kind="results"):
        self.calls.append(kind)
        if self.fail:
            raise requests.ConnectionError("timeout")
        files = {
            "results": "jolpica/rezultaty-posledney-gonki.json",
            "qualifying": "jolpica/kvalifikatsiya-etapa-pervye-5.json",
        }
        return load(files[kind]) if kind in files else EMPTY_RACES

    def standings(self, season, round=None, kind="driverStandings"):
        self.calls.append(f"{kind} {season}")
        if round:
            name = "lichnyy-zachet" if kind == "driverStandings" else "kubok-konstruktorov"
            return load(f"jolpica/{name}.json")
        if season == 2025:
            return load("jolpica/itogovyy-zachet-proshlogo-sezona-pervye-10.json")
        return EMPTY_STANDINGS

    def driver_seasons(self, driver_id):
        self.calls.append(f"seasons {driver_id}")
        if driver_id == "antonelli":
            return load("jolpica/sezony-pilota.json")
        return {"MRData": {"SeasonTable": {"Seasons": [{"season": "2026"}]}}}


ROOKIE = {
    "driver_number": 72,
    "name_acronym": "TST",
    "first_name": "Test",
    "last_name": "Rookie",
    "full_name": "Test ROOKIE",
    "team_name": "Ferrari",
    "team_colour": "ED1131",
    "headshot_url": None,
}


class FakeOpenF1:
    def __init__(self, fail=False):
        self.fail = fail
        self.calls = []

    def _check(self, name):
        self.calls.append(name)
        if self.fail:
            raise requests.HTTPError("429 Client Error")

    def sessions(self, year):
        self._check("sessions")
        return load("openf1/sessii-etapa.json")

    def drivers(self, session_key):
        self._check(f"drivers {session_key}")
        rows = load("openf1/piloty-sessii.json")
        return rows + [ROOKIE] if session_key == 11397 else rows

    def session_result(self, session_key):
        self._check(f"session_result {session_key}")
        return load("openf1/rezultaty-praktiki-pervye-5.json") if session_key == 11397 else []


def mexico():
    event = Event.objects.create(
        series=Series.objects.get(code="f1"),
        season=2026,
        round=19,
        name="Mexico City Grand Prix",
        start_date=date(2026, 10, 30),
        end_date=date(2026, 11, 1),
        external_id="2026-19",
    )
    for session_type, name, start in [
        (Session.Type.FP1, "Practice 1", utc(2026, 10, 30, 18, 30)),
        (Session.Type.FP2, "Practice 2", utc(2026, 10, 30, 22)),
        (Session.Type.FP3, "Practice 3", utc(2026, 10, 31, 17, 30)),
        (Session.Type.QUALIFYING, "Qualifying", utc(2026, 10, 31, 21)),
        (Session.Type.RACE, "Race", utc(2026, 11, 1, 20)),
    ]:
        Session.objects.create(event=event, type=session_type, name=name, start_time=start, external_id=session_type)
    return event


class ResultsSyncTests(TestCase):
    def setUp(self):
        self.event = mexico()
        self.jolpica = FakeJolpica()
        self.openf1 = FakeOpenF1()

    def sync(self):
        return F1ResultsSyncService(jolpica=self.jolpica, openf1=self.openf1).sync_event(self.event)

    def session(self, session_type):
        return self.event.sessions.get(type=session_type)

    def test_race_results(self):
        run = self.sync()
        self.assertEqual(run.status, SyncRun.Status.OK)
        race = self.session(Session.Type.RACE)
        self.assertEqual(race.results.count(), 22)
        winner = race.results.get(position=1)
        self.assertEqual(winner.driver.code, "VER")
        self.assertEqual(winner.constructor.name, "Red Bull")
        self.assertEqual(winner.points, Decimal("25"))
        self.assertEqual((winner.grid, winner.laps), (5, 71))
        self.assertEqual(winner.race_time, "2:20:28.772")
        self.assertEqual(winner.fastest_lap_ms, 79328)

    def test_retired_driver_has_no_position(self):
        self.sync()
        retired = self.session(Session.Type.RACE).results.filter(position_text="R")
        self.assertEqual(retired.count(), 5)
        self.assertTrue(all(result.position is None for result in retired))
        self.assertEqual(list(self.session(Session.Type.RACE).results.all())[-1].position, None)

    def test_qualifying_keeps_best_lap(self):
        self.sync()
        pole = self.session(Session.Type.QUALIFYING).results.get(position=1)
        self.assertEqual(pole.driver.code, "HAM")
        self.assertEqual(pole.race_time, "1:16.514")
        self.assertEqual(pole.fastest_lap_ms, 76514)

    def test_standings_after_round(self):
        self.sync()
        leader = DriverStanding.objects.get(event=self.event, position=1)
        self.assertEqual((leader.driver.code, leader.points, leader.wins), ("ANT", Decimal("380"), 9))
        self.assertEqual(DriverStanding.objects.filter(event=self.event).count(), 24)
        team = ConstructorStanding.objects.get(event=self.event, position=1)
        self.assertEqual((team.constructor.name, team.points), ("Mercedes", Decimal("630")))

    def test_standings_of_previous_round_are_skipped(self):
        self.event.round = 20
        self.event.save()
        self.sync()
        self.assertFalse(DriverStanding.objects.exists())
        self.assertFalse(ConstructorStanding.objects.exists())

    def test_current_season_in_career(self):
        self.sync()
        season = DriverSeason.objects.get(driver__code="ANT", season=2026)
        self.assertEqual((season.team_name, season.position, season.points), ("Mercedes", 1, Decimal("380")))

    def test_older_round_keeps_career_row(self):
        self.sync()
        later = Event.objects.create(
            series=self.event.series,
            season=2026,
            round=self.event.round + 1,
            name="Brazilian Grand Prix",
            start_date=date(2026, 11, 8),
            end_date=date(2026, 11, 8),
        )
        antonelli = Driver.objects.get(code="ANT")
        DriverStanding.objects.create(event=later, driver=antonelli, position=1, points=Decimal("405"), wins=10)
        DriverSeason.objects.filter(driver=antonelli, season=2026).update(points=Decimal("405"), wins=10)
        self.sync()
        season = DriverSeason.objects.get(driver=antonelli, season=2026)
        self.assertEqual((season.points, season.wins), (Decimal("405"), 10))

    def test_openf1_keys_linked(self):
        self.sync()
        keys = dict(self.event.sessions.values_list("type", "openf1_session_key"))
        self.assertEqual(keys[Session.Type.FP1], 11397)
        self.assertEqual(keys[Session.Type.QUALIFYING], 11400)
        self.assertEqual(keys[Session.Type.RACE], 11404)

    def test_session_time_taken_from_openf1(self):
        race = self.session(Session.Type.RACE)
        race.start_time = utc(2026, 11, 1, 23)
        race.save()
        self.sync()
        race.refresh_from_db()
        self.assertEqual((race.start_time, race.openf1_session_key), (utc(2026, 11, 1, 20), 11404))

    def test_race_a_day_off_is_still_linked(self):
        race = self.session(Session.Type.RACE)
        race.start_time = utc(2026, 10, 31, 20)
        race.save()
        self.sync()
        race.refresh_from_db()
        self.assertEqual((race.start_time, race.openf1_session_key), (utc(2026, 11, 1, 20), 11404))

    def test_photos_and_team_colours(self):
        self.sync()
        norris = Driver.objects.get(code="NOR")
        self.assertIn("lannor01", norris.headshot_url)
        self.assertEqual(norris.number, 1)
        self.assertEqual(Constructor.objects.get(jolpica_id="mclaren").color, "#F47600")
        self.assertEqual(Constructor.objects.get(jolpica_id="ferrari").color, "#ED1131")

    def test_rate_limit_counted_per_round(self):
        self.jolpica.http = mock.Mock(last_status=200, rate_limited=1)
        first = self.sync()
        second = self.sync()
        self.assertIn("429 Too Many Requests: 1", first.message)
        self.assertNotIn("429", second.message)

    def test_past_season_keeps_current_colours(self):
        F1ResultsSyncService(jolpica=self.jolpica, openf1=self.openf1, history=True).sync_event(self.event)
        self.assertEqual(Constructor.objects.get(jolpica_id="mclaren").color, "")

    def test_practice_from_openf1(self):
        self.sync()
        fp1 = self.session(Session.Type.FP1)
        top = fp1.results.get(position=1)
        self.assertEqual((top.driver.code, top.constructor.name), ("LEC", "Ferrari"))
        self.assertEqual((top.race_time, top.fastest_lap_ms, top.laps), ("1:18.128", 78128, 29))
        self.assertEqual(fp1.results.count(), 4)

    def test_practice_rookie_gets_placeholder(self):
        self.sync()
        rookie = self.session(Session.Type.FP1).results.get(position=3).driver
        self.assertEqual((rookie.jolpica_id, rookie.code, rookie.last_name), ("openf1-tst", "TST", "Rookie"))
        self.assertNotIn("seasons openf1-tst", self.jolpica.calls)

    def test_career_from_final_standings(self):
        self.sync()
        seasons = dict(DriverSeason.objects.filter(driver__code="ANT").values_list("season", "position"))
        self.assertEqual(seasons, {2025: 7, 2026: 1})
        self.assertEqual(self.jolpica.calls.count("driverStandings 2025"), 1)

    def test_second_run_changes_nothing(self):
        self.sync()
        run = F1ResultsSyncService(jolpica=self.jolpica, openf1=self.openf1).sync_event(self.event)
        self.assertEqual((run.status, run.created_count, run.updated_count), (SyncRun.Status.OK, 0, 0))
        self.assertEqual(self.jolpica.calls.count("seasons antonelli"), 1)

    def test_jolpica_down(self):
        self.jolpica = FakeJolpica(fail=True)
        run = self.sync()
        self.assertEqual(run.status, SyncRun.Status.ERROR)
        self.assertFalse(SessionResult.objects.exists())
        self.assertEqual(self.openf1.calls, [])

    def test_openf1_down_keeps_jolpica_data(self):
        self.openf1 = FakeOpenF1(fail=True)
        run = self.sync()
        self.assertEqual(run.status, SyncRun.Status.PARTIAL)
        self.assertIn("OpenF1", run.message)
        self.assertEqual(self.session(Session.Type.RACE).results.count(), 22)
        self.assertFalse(self.session(Session.Type.FP1).results.exists())

    def test_requests_per_event(self):
        self.sync()
        self.assertEqual(self.openf1.calls.count("sessions"), 1)
        self.assertEqual(self.openf1.calls.count("drivers 11404"), 1)


class StatusHttp:
    def __init__(self, status):
        self.status = status

    def get_json(self, url, params=None):
        response = requests.Response()
        response.status_code = self.status
        raise requests.HTTPError(f"{self.status} Client Error", response=response)


class OpenF1ClientTests(SimpleTestCase):
    def test_not_found_means_no_data(self):
        self.assertEqual(OpenF1Client(http=StatusHttp(404)).session_result(11413), [])

    def test_other_errors_are_raised(self):
        with self.assertRaises(requests.HTTPError):
            OpenF1Client(http=StatusHttp(500)).session_result(11413)


class TimeFormatTests(SimpleTestCase):
    def test_lap_ms(self):
        self.assertEqual(lap_ms("1:19.328"), 79328)
        self.assertEqual(lap_ms("59.5"), 59500)
        self.assertIsNone(lap_ms(""))

    def test_format_lap(self):
        self.assertEqual(format_lap(78128), "1:18.128")
        self.assertEqual(format_lap(61005), "1:01.005")


class TaskTests(TestCase):
    def setUp(self):
        self.event = mexico()

    def test_nightly_task_created(self):
        task = PeriodicTask.objects.get(task="f1.tasks.sync_f1_results")
        self.assertEqual((task.crontab.hour, task.crontab.minute), ("4", "20"))

    def test_finished_event_without_results(self):
        self.assertEqual(events_to_sync(utc(2026, 11, 20)), [self.event])

    def test_race_still_going(self):
        self.assertEqual(events_to_sync(utc(2026, 11, 1, 21)), [])

    def test_same_evening_after_the_race(self):
        self.assertEqual(events_to_sync(utc(2026, 11, 1, 23, 30)), [self.event])

    def test_event_without_race_time_waits_for_next_day(self):
        self.event.sessions.filter(type=Session.Type.RACE).update(start_time=None)
        self.assertEqual(events_to_sync(utc(2026, 11, 1, 23, 30)), [])
        self.assertEqual(events_to_sync(utc(2026, 11, 2, 4, 20)), [self.event])

    def test_recent_event_is_synced_again(self):
        F1ResultsSyncService(jolpica=FakeJolpica(), openf1=FakeOpenF1()).sync_event(self.event)
        self.assertEqual(events_to_sync(utc(2026, 11, 3)), [self.event])
        self.assertEqual(events_to_sync(utc(2026, 11, 20)), [])

    def test_partial_event_is_synced_again(self):
        F1ResultsSyncService(jolpica=FakeJolpica(), openf1=FakeOpenF1(fail=True)).sync_event(self.event)
        self.assertEqual(events_to_sync(utc(2026, 11, 20)), [self.event])
        F1ResultsSyncService(jolpica=FakeJolpica(), openf1=FakeOpenF1()).sync_event(self.event)
        self.assertEqual(events_to_sync(utc(2026, 11, 20)), [])

    def test_task_runs_service(self):
        run = SyncRun(status=SyncRun.Status.OK, created_count=3, updated_count=1)
        now = utc(2026, 11, 2, 4, 20)
        with mock.patch("f1.tasks.timezone.now", return_value=now):
            with mock.patch("f1.tasks.F1ResultsSyncService.sync_event", return_value=run) as sync_event:
                result = sync_f1_results()
        sync_event.assert_called_once_with(self.event)
        self.assertEqual(result, "f1 results: r19 OK, created 3, updated 1")

    def test_nothing_to_sync(self):
        with mock.patch("f1.tasks.timezone.now", return_value=utc(2026, 10, 1)):
            self.assertEqual(sync_f1_results(), "f1 results: nothing to sync")
        self.assertIsNone(cache.get(LOCK))

    def test_second_run_waits_for_the_first(self):
        cache.add(LOCK, True)
        self.addCleanup(cache.delete, LOCK)
        with mock.patch("f1.tasks.F1ResultsSyncService.sync_event") as sync_event:
            self.assertEqual(sync_f1_results(), "f1 results: already running")
        sync_event.assert_not_called()

    def test_lock_released_after_error(self):
        with mock.patch("f1.tasks.timezone.now", return_value=utc(2026, 11, 2, 4, 20)):
            with mock.patch("f1.tasks.F1ResultsSyncService.sync_event", side_effect=RuntimeError):
                with self.assertRaises(RuntimeError):
                    sync_f1_results()
        self.assertIsNone(cache.get(LOCK))
