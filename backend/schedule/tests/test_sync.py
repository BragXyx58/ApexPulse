import json
from collections import defaultdict
from datetime import date, datetime, timezone
from unittest import mock

import requests
from django.conf import settings
from django.core.cache import cache
from django.test import SimpleTestCase, TestCase, override_settings
from django_celery_beat.models import PeriodicTask

from schedule.clients import HttpClient
from schedule.models import Circuit, Event, Series, Session, SyncRun
from schedule.providers import PROVIDERS, JolpicaScheduleProvider, TheSportsDBProvider
from schedule.services import ScheduleSyncService
from schedule.tasks import seasons_to_sync, sync_schedule

SOURCES = settings.BASE_DIR / "fixtures" / "sources"


def load(name):
    with open(SOURCES / name, encoding="utf-8") as file:
        return json.load(file)


def by_round(name):
    rounds = defaultdict(list)
    for row in load(name)["events"]:
        rounds[int(row["intRound"])].append(row)
    return dict(rounds)


class FakeSportsDB:
    def __init__(self, rounds, fail=()):
        self.rounds = rounds
        self.fail = fail
        self.calls = []

    def events_round(self, league_id, season, round):
        self.calls.append(round)
        if round in self.fail:
            raise requests.ConnectionError("timeout")
        return {"events": self.rounds.get(round)}


class FakeJolpica:
    def __init__(self, data):
        self.data = data

    def calendar(self, season):
        return self.data


def sportsdb(rounds, fail=()):
    return lambda series: TheSportsDBProvider(client=FakeSportsDB(rounds, fail))


class SportsDBProviderTests(TestCase):
    def fetch(self, code, rounds):
        client = FakeSportsDB(rounds)
        events = TheSportsDBProvider(client=client).fetch_events(Series.objects.get(code=code), 2026)
        return events, client

    def types(self, event):
        return {s.name: s.type for s in event.sessions}

    def test_wsbk_round(self):
        events, _ = self.fetch("wsbk", {1: load("thesportsdb/wsbk-etap-1.json")["events"]})
        event = events[0]
        self.assertEqual(event.name, "Australian")
        self.assertEqual(event.external_id, "4454-2026-1")
        self.assertEqual(event.circuit.tsdb_venue_id, "15602")
        self.assertEqual(
            self.types(event),
            {
                "Free Practice 1": "FP1",
                "Free Practice 2": "FP2",
                "Free Practice 3": "FP3",
                "Superpole": "QUALIFYING",
                "Warm Up": "OTHER",
                "Race 1": "RACE",
                "Superpole Race": "SPRINT",
                "Race 2": "RACE",
            },
        )

    def test_motogp_round(self):
        events, _ = self.fetch("motogp", {1: load("thesportsdb/motogp-etap-20.json")["events"]})
        types = self.types(events[0])
        self.assertEqual(events[0].name, "Qatar")
        self.assertEqual(types["Race"], "RACE")
        self.assertEqual(types["Sprint Race"], "SPRINT")
        self.assertEqual(types["Practice"], "OTHER")

    def test_wec_round(self):
        events, _ = self.fetch("wec", {1: load("thesportsdb/wec-etap-8.json")["events"]})
        types = self.types(events[0])
        self.assertEqual(events[0].name, "6 Hours of Monza")
        self.assertEqual(types["Hyperpole - Hypercar"], "QUALIFYING")
        self.assertEqual(types["Race"], "RACE")

    def test_single_session_round(self):
        events, _ = self.fetch("imsa", {1: load("thesportsdb/imsa-etap-1.json")["events"]})
        self.assertEqual(events[0].name, "Rolex 24 At DAYTONA")
        self.assertEqual(self.types(events[0]), {"Race": "RACE"})

    def test_stops_after_two_empty_rounds(self):
        _, client = self.fetch("dtm", {1: load("thesportsdb/dtm-etap-1.json")["events"]})
        self.assertEqual(client.calls, [1, 2, 3])

    def test_skips_one_missing_round(self):
        rows = by_round("thesportsdb/granichnyy-sluchay-dtm-bez-vremeni.json")
        del rows[3]
        events, _ = self.fetch("dtm", rows)
        self.assertEqual([e.round for e in events], [1, 2, 4, 5, 6, 7, 8])

    def test_season_endpoint_is_cut_at_15(self):
        rows = load("thesportsdb/granichnyy-sluchay-sezon-indycar-obrezan-na-15.json")["events"]
        self.assertEqual(len(rows), 15)
        last_round = [r["strEvent"] for r in rows if r["intRound"] == "4"]
        self.assertFalse(any(name.endswith("Grand Prix") for name in last_round))

    def test_rounds_give_more_than_15_sessions(self):
        events, _ = self.fetch(
            "dtm",
            {
                1: load("thesportsdb/wsbk-etap-1.json")["events"],
                2: load("thesportsdb/wec-etap-8.json")["events"],
            },
        )
        self.assertEqual(sum(len(e.sessions) for e in events), 16)


class JolpicaProviderTests(TestCase):
    def setUp(self):
        provider = JolpicaScheduleProvider(client=FakeJolpica(load("jolpica/kalendar-sezona.json")))
        self.events = provider.fetch_events(Series.objects.get(code="f1"), 2026)

    def test_whole_season(self):
        self.assertEqual(len(self.events), 23)

    def test_sprint_weekend(self):
        china = self.events[1]
        self.assertEqual([s.type for s in china.sessions], ["FP1", "SPRINT_QUALI", "SPRINT", "QUALIFYING", "RACE"])

    def test_country_names_are_unified(self):
        countries = {event.circuit.country for event in self.events}
        self.assertIn("United States", countries)
        self.assertIn("United Kingdom", countries)
        self.assertNotIn("USA", countries)

    def test_event_fields(self):
        australia = self.events[0]
        self.assertEqual(australia.external_id, "2026-1")
        self.assertEqual(australia.start_date, date(2026, 3, 6))
        self.assertEqual(australia.end_date, date(2026, 3, 8))
        self.assertEqual(australia.circuit.jolpica_id, "albert_park")
        self.assertEqual(australia.sessions[-1].start_time, datetime(2026, 3, 8, 4, tzinfo=timezone.utc))


class SyncServiceTests(TestCase):
    def setUp(self):
        self.dtm = Series.objects.get(code="dtm")
        self.rounds = by_round("thesportsdb/granichnyy-sluchay-dtm-bez-vremeni.json")

    def sync(self, rounds=None, fail=()):
        service = ScheduleSyncService(provider_factory=sportsdb(rounds or self.rounds, fail))
        return service.sync(self.dtm, 2026)

    def test_first_sync(self):
        run = self.sync()
        self.assertEqual(run.status, SyncRun.Status.OK)
        self.assertEqual(Event.objects.filter(series=self.dtm).count(), 8)
        self.assertEqual(run.created_count, 8 + 15)
        self.assertTrue(self.dtm.events.first().circuit)

    def test_midnight_is_tba(self):
        self.sync()
        lausitz = Event.objects.get(series=self.dtm, round=3)
        race_1 = lausitz.sessions.get(name="Race 1")
        race_2 = lausitz.sessions.get(name="Race 2")
        self.assertTrue(race_1.is_tba)
        self.assertEqual(race_2.start_time, datetime(2026, 6, 21, 7, tzinfo=timezone.utc))
        self.assertEqual(lausitz.start_date, date(2026, 6, 20))

    def test_second_sync_changes_nothing(self):
        self.sync()
        run = self.sync()
        self.assertEqual((run.created_count, run.updated_count), (0, 0))

    def test_time_announced_later(self):
        self.sync()
        self.rounds[1][0]["strTimestamp"] = "2026-04-25T12:30:00"
        run = self.sync()
        self.assertEqual(run.updated_count, 1)
        session = Session.objects.get(external_id=self.rounds[1][0]["idEvent"])
        self.assertFalse(session.is_tba)

    def test_time_confirmed_by_openf1_is_kept(self):
        self.sync()
        session = Session.objects.get(external_id=self.rounds[1][1]["idEvent"])
        confirmed = datetime(2026, 4, 25, 9, tzinfo=timezone.utc)
        Session.objects.filter(pk=session.pk).update(start_time=confirmed, openf1_session_key=99001)
        self.sync()
        session.refresh_from_db()
        self.assertEqual(session.start_time, confirmed)

    def test_round_removed_from_source(self):
        self.sync()
        del self.rounds[8]
        run = self.sync()
        self.assertTrue(Event.objects.get(series=self.dtm, round=8).is_cancelled)
        self.assertEqual(run.updated_count, 1)

    def test_manual_event_is_kept(self):
        manual = Event.objects.create(
            series=self.dtm, season=2026, round=1, name="Show run", start_date=date(2026, 5, 1), end_date=date(2026, 5, 1)
        )
        self.sync()
        manual.refresh_from_db()
        self.assertFalse(manual.is_cancelled)

    def test_failed_round_is_partial(self):
        self.sync()
        run = self.sync(fail=(8,))
        self.assertEqual(run.status, SyncRun.Status.PARTIAL)
        self.assertIn("round 8", run.message)
        self.assertFalse(Event.objects.get(series=self.dtm, round=8).is_cancelled)

    def test_source_down(self):
        self.sync()
        error = requests.HTTPError("503", response=mock.Mock(status_code=503))
        provider = mock.Mock(spec=["errors", "fetch_events"], errors=[], fetch_events=mock.Mock(side_effect=error))
        run = ScheduleSyncService(provider_factory=lambda s: provider).sync(self.dtm, 2026)
        self.assertEqual(run.status, SyncRun.Status.ERROR)
        self.assertEqual(run.http_status, 503)
        self.assertEqual(run.message, "503")
        self.assertFalse(Event.objects.filter(is_cancelled=True).exists())

    def test_empty_answer_cancels_nothing(self):
        self.sync()
        run = self.sync(rounds={})
        self.assertEqual(run.status, SyncRun.Status.OK)
        self.assertFalse(Event.objects.filter(is_cancelled=True).exists())

    def test_rate_limit_is_noted(self):
        client = FakeSportsDB(self.rounds)
        client.http = mock.Mock(last_status=200, rate_limited=2)
        run = ScheduleSyncService(provider_factory=lambda s: TheSportsDBProvider(client=client)).sync(self.dtm, 2026)
        self.assertEqual(run.status, SyncRun.Status.OK)
        self.assertEqual(run.message, "429 Too Many Requests: 2")

    def test_old_country_name_is_fixed(self):
        Circuit.objects.create(name="Circuit Zandvoort", country="The Netherlands", tsdb_venue_id="1")
        self.sync()
        self.assertEqual(Circuit.objects.get(name="Circuit Zandvoort").country, "Netherlands")

    def test_logo_from_source(self):
        self.sync()
        self.dtm.refresh_from_db()
        self.assertTrue(self.dtm.logo_url.startswith("https://"))


class FakeClock:
    def __init__(self, now):
        self.now = now

    def time(self):
        return self.now

    def sleep(self, seconds):
        self.now += seconds


@override_settings(CACHES={"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}})
class HttpClientTests(SimpleTestCase):
    def setUp(self):
        cache.clear()

    def response(self, status, headers=None):
        return mock.Mock(status_code=status, headers=headers or {}, json=mock.Mock(return_value={"ok": True}))

    @mock.patch("schedule.clients.time.sleep")
    def test_waits_and_retries_after_429(self, sleep):
        client = HttpClient(min_interval_s=0)
        client._session.get = mock.Mock(side_effect=[self.response(429, {"Retry-After": "7"}), self.response(200)])
        self.assertEqual(client.get_json("https://example.com"), {"ok": True})
        sleep.assert_called_with(7)
        self.assertEqual(client.last_status, 200)
        self.assertEqual(client.rate_limited, 1)

    @mock.patch("schedule.clients.time.sleep")
    def test_keeps_interval_between_requests(self, sleep):
        client = HttpClient(min_interval_s=6)
        client._session.get = mock.Mock(return_value=self.response(200))
        client.get_json("https://example.com")
        client.get_json("https://example.com")
        self.assertTrue(sleep.called)
        self.assertGreater(sleep.call_args[0][0], 5)

    def requests_from(self, *names):
        clock = FakeClock(1000.5)
        with mock.patch("schedule.clients.time", clock):
            for name in names:
                client = HttpClient(min_interval_s=2, name=name)
                client._session.get = mock.Mock(return_value=self.response(200))
                client.get_json("https://example.com")
        return clock.now

    def test_interval_shared_between_clients(self):
        self.assertEqual(self.requests_from("openf1", "openf1", "openf1"), 1004)

    def test_other_api_does_not_wait(self):
        self.assertEqual(self.requests_from("openf1", "jolpica"), 1000.5)


class TaskTests(TestCase):
    def test_nightly_tasks_created(self):
        tasks = PeriodicTask.objects.filter(task="schedule.tasks.sync_schedule")
        self.assertEqual(tasks.count(), 8)
        self.assertTrue(all(task.crontab.hour in ("3", "4") for task in tasks))

    def test_inactive_series_skipped(self):
        Series.objects.filter(code="imsa").update(is_active=False)
        self.assertEqual(sync_schedule("imsa", 2026), "imsa: skipped")
        self.assertFalse(SyncRun.objects.exists())

    def test_task_runs_sync(self):
        client = FakeSportsDB({1: load("thesportsdb/imsa-etap-1.json")["events"]})
        with mock.patch.dict(PROVIDERS, {Series.Source.THESPORTSDB: lambda: TheSportsDBProvider(client=client)}):
            result = sync_schedule("imsa", 2026)
        self.assertEqual(result, "imsa: 2026 OK, created 2, updated 0")

    def test_next_season_in_november_and_december(self):
        self.assertEqual(seasons_to_sync(date(2026, 10, 31)), [2026])
        self.assertEqual(seasons_to_sync(date(2026, 11, 1)), [2026, 2027])
        self.assertEqual(seasons_to_sync(date(2026, 12, 31)), [2026, 2027])

    def test_task_without_season_in_december(self):
        client = FakeSportsDB({1: load("thesportsdb/imsa-etap-1.json")["events"]})
        december = datetime(2026, 12, 1, 3, tzinfo=timezone.utc)
        with mock.patch.dict(PROVIDERS, {Series.Source.THESPORTSDB: lambda: TheSportsDBProvider(client=client)}):
            with mock.patch("schedule.tasks.timezone.now", return_value=december):
                result = sync_schedule("imsa")
        self.assertEqual(result, "imsa: 2026 OK, created 2, updated 0; 2027 OK, created 2, updated 0")
        self.assertEqual(SyncRun.objects.count(), 2)
