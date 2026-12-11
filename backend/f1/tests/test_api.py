from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import override_settings
from rest_framework.test import APITestCase

from accounts.models import FavoriteDriver
from f1.models import Driver
from f1.services import F1ResultsSyncService
from f1.telemetry import TelemetrySyncService
from f1.tests.test_sync import FakeJolpica, FakeOpenF1, mexico
from f1.tests.test_telemetry import FakeOpenF1 as FakeTelemetry
from schedule.models import Event, Series, Session

User = get_user_model()

LOCAL_CACHE = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}


@override_settings(CACHES=LOCAL_CACHE)
class F1ApiTestCase(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.event = mexico()
        F1ResultsSyncService(jolpica=FakeJolpica(), openf1=FakeOpenF1()).sync_event(cls.event)
        race = cls.event.sessions.get(type=Session.Type.RACE)
        TelemetrySyncService(openf1=FakeTelemetry()).sync_session(race)
        cls.user = User.objects.create_user(email="fan@example.com", password="Verstappen33!")

    def setUp(self):
        cache.clear()
        self.client.force_authenticate(self.user)

    def future_races(self, count):
        for number in range(count):
            start = date(2026, 11, 8) + timedelta(days=7 * number)
            event = Event.objects.create(
                series=Series.objects.get(code="f1"),
                season=2026,
                round=20 + number,
                name=f"Round {20 + number}",
                start_date=start,
                end_date=start,
            )
            Session.objects.create(
                event=event,
                type=Session.Type.RACE,
                name="Race",
                start_time=datetime(start.year, start.month, start.day, 14, tzinfo=timezone.utc),
            )


class GuestTests(F1ApiTestCase):
    def test_guest_gets_401(self):
        self.client.force_authenticate(None)
        for url in [
            f"/api/f1/events/{self.event.pk}/results/",
            f"/api/f1/events/{self.event.pk}/race-control/",
            "/api/f1/standings/drivers/",
            "/api/f1/drivers/",
            "/api/f1/drivers/norris/",
            "/api/f1/constructors/",
        ]:
            response = self.client.get(url)
            self.assertEqual(response.status_code, 401, url)
            self.assertEqual(response.data["code"], "not_authenticated")


class ResultsTests(F1ApiTestCase):
    def url(self, **params):
        return self.client.get(f"/api/f1/events/{self.event.pk}/results/", params)

    def test_race_by_default(self):
        data = self.url().data
        self.assertEqual(data["session"]["type"], "RACE")
        self.assertEqual([s["type"] for s in data["sessions"]], ["RACE", "QUALIFYING", "FP1"])
        winner = data["results"][0]
        self.assertEqual(winner["position"], 1)
        self.assertEqual((winner["driver"]["id"], winner["constructor"]["name"]), ("max_verstappen", "Red Bull"))
        self.assertEqual(winner["time"], "2:20:28.772")
        self.assertEqual((winner["best_lap_ms"], winner["points"]), (79328, Decimal("25.0")))
        self.assertEqual(len(data["results"]), 22)
        self.assertEqual(data["telemetry"], "ready")

    def test_fastest_lap_and_retired(self):
        rows = self.url().data["results"]
        self.assertEqual([r["driver"]["code"] for r in rows if r["fastest_lap"]], ["HAM"])
        self.assertEqual(rows[-1]["position"], None)
        self.assertEqual(rows[-1]["position_text"], "R")

    def test_favourite_driver_is_marked(self):
        FavoriteDriver.objects.create(user=self.user, driver=Driver.objects.get(code="NOR"))
        rows = self.url().data["results"]
        self.assertEqual([r["driver"]["code"] for r in rows if r["favourite"]], ["NOR"])

    def test_other_session(self):
        self.assertIsNone(self.url(session="qualifying").data["telemetry"])
        pole = self.url(session="qualifying").data["results"][0]
        self.assertEqual((pole["driver"]["code"], pole["time"], pole["fastest_lap"]), ("HAM", "1:16.514", False))
        self.assertEqual(self.url(session="FP1").data["results"][0]["driver"]["code"], "LEC")

    def test_neighbour_rounds(self):
        self.future_races(2)
        data = self.url().data
        self.assertEqual((data["previous"], data["next"]["name"]), (None, "Round 20"))
        self.assertIn("circuit", data["event"])

    def test_session_without_results(self):
        self.assertEqual(self.url(session="SPRINT").status_code, 404)

    def test_not_an_f1_event(self):
        dtm = Event.objects.create(
            series=Series.objects.get(code="dtm"), season=2026, round=1, name="Red Bull Ring",
            start_date=date(2026, 4, 25), end_date=date(2026, 4, 26),
        )
        self.assertEqual(self.client.get(f"/api/f1/events/{dtm.pk}/results/").status_code, 404)


class RaceControlTests(F1ApiTestCase):
    def test_messages_and_interruptions(self):
        data = self.client.get(f"/api/f1/events/{self.event.pk}/race-control/").data
        self.assertEqual(data["session"]["type"], "RACE")
        messages = [m["message"] for m in data["messages"]]
        self.assertIn("RED FLAG - RACE SUSPENDED", messages)
        self.assertTrue(all(m["flag"] != "BLUE" for m in data["messages"]))
        self.assertEqual([i["kind"] for i in data["interruptions"]], ["SAFETY_CAR", "RED_FLAG"])

    def test_event_without_race_control(self):
        dry = Event.objects.create(
            series=Series.objects.get(code="f1"), season=2026, round=1, name="Australian Grand Prix",
            start_date=date(2026, 3, 6), end_date=date(2026, 3, 8),
        )
        data = self.client.get(f"/api/f1/events/{dry.pk}/race-control/").data
        self.assertEqual((data["session"], data["messages"]), (None, []))


class SeasonTests(F1ApiTestCase):
    def test_seasons_with_results(self):
        self.assertEqual(self.client.get("/api/f1/seasons/").data["seasons"][0], 2026)

    def test_season_events(self):
        self.future_races(2)
        events = self.client.get("/api/f1/seasons/2026/events/").data["events"]
        statuses = [(event["round"], event["status"]) for event in events]
        self.assertEqual(statuses, [(19, "finished"), (20, "next"), (21, "upcoming")])
        mexico = events[0]
        self.assertEqual([row["driver"]["code"] for row in mexico["podium"]], ["VER", "HAM", "ANT"])
        self.assertEqual((mexico["pole"]["driver"]["code"], mexico["sprint"]), ("HAM", False))
        self.assertEqual([event["telemetry"] for event in events], [True, False, False])

    def test_cancelled_round(self):
        self.future_races(1)
        Event.objects.filter(round=20).update(is_cancelled=True)
        events = self.client.get("/api/f1/seasons/2026/events/").data["events"]
        self.assertEqual(events[1]["status"], "cancelled")

    def test_unknown_season(self):
        self.assertEqual(self.client.get("/api/f1/seasons/1949/events/").status_code, 404)


class StandingsTests(F1ApiTestCase):
    def test_drivers(self):
        data = self.client.get("/api/f1/standings/drivers/").data
        self.assertEqual((data["season"], data["event"]["round"]), (2026, 19))
        leader = data["standings"][0]
        self.assertEqual((leader["driver"]["code"], leader["points"], leader["wins"]), ("ANT", Decimal("380.0"), 9))
        self.assertEqual(leader["constructor"]["name"], "Mercedes")
        self.assertEqual(len(data["standings"]), 24)

    def test_champion_when_title_is_decided(self):
        self.future_races(4)
        data = self.client.get("/api/f1/standings/drivers/").data
        champion = data["champion"]
        self.assertEqual((champion["driver"]["code"], champion["round"]), ("ANT", 19))
        self.assertEqual((champion["points_left"], champion["rounds_left"], data["rounds"]), (100, 4, 5))
        self.assertEqual((champion["runner_up"]["driver"]["code"], champion["runner_up"]["points"]), ("VER", 261))
        self.assertEqual((champion["decided"]["event"]["round"], champion["decided"]["rounds_left"]), (19, 4))

    def test_no_champion_while_title_is_open(self):
        self.future_races(5)
        self.assertIsNone(self.client.get("/api/f1/standings/drivers/").data["champion"])

    def test_constructors(self):
        data = self.client.get("/api/f1/standings/constructors/").data
        self.assertEqual(data["standings"][0]["constructor"]["name"], "Mercedes")
        self.assertEqual(data["champion"]["constructor"]["id"], "mercedes")

    def test_unknown_kind(self):
        self.assertEqual(self.client.get("/api/f1/standings/teams/").status_code, 404)

    def test_bad_season(self):
        response = self.client.get("/api/f1/standings/drivers/", {"season": "last"})
        self.assertEqual((response.status_code, response.data["code"]), (400, "invalid"))

    def test_season_without_data(self):
        data = self.client.get("/api/f1/standings/drivers/", {"season": 2025}).data
        self.assertEqual((data["event"], data["standings"]), (None, []))


class DriverTests(F1ApiTestCase):
    def test_list(self):
        rows = self.client.get("/api/f1/drivers/").data["drivers"]
        self.assertEqual(rows[0]["driver"]["code"], "ANT")
        norris = next(r for r in rows if r["driver"]["code"] == "NOR")
        self.assertEqual((norris["constructor"]["name"], norris["position"]), ("McLaren", 6))
        self.assertNotIn("TST", [r["driver"]["code"] for r in rows])

    def test_page(self):
        data = self.client.get("/api/f1/drivers/norris/").data
        self.assertEqual((data["driver"]["nationality"], data["constructor"]["id"]), ("British", "mclaren"))
        self.assertEqual(data["stats"]["points"], Decimal("221.0"))
        self.assertEqual((data["stats"]["races"], data["stats"]["best_finish"], data["stats"]["poles"]), (1, 5, 0))
        self.assertEqual([(r["event"]["round"], r["position"], r["grid"]) for r in data["results"]], [(19, 5, 6)])

    def test_pole_and_podium(self):
        stats = self.client.get("/api/f1/drivers/hamilton/").data["stats"]
        self.assertEqual((stats["poles"], stats["podiums"]), (1, 1))

    def test_unknown_driver(self):
        self.assertEqual(self.client.get("/api/f1/drivers/schumacher/").status_code, 404)


class ConstructorTests(F1ApiTestCase):
    def test_list(self):
        rows = self.client.get("/api/f1/constructors/").data["constructors"]
        self.assertEqual(rows[0]["constructor"]["id"], "mercedes")
        mclaren = next(r for r in rows if r["constructor"]["id"] == "mclaren")
        self.assertEqual(mclaren["constructor"]["color"], "#F47600")
        self.assertEqual(sorted(d["code"] for d in mclaren["drivers"]), ["NOR", "PIA"])

    def test_page(self):
        data = self.client.get("/api/f1/constructors/mclaren/").data
        drivers = [(d["driver"]["code"], d["points"]) for d in data["drivers"]]
        self.assertEqual(drivers, [("NOR", Decimal("10.0")), ("PIA", Decimal("0.0"))])
        self.assertEqual(data["results"][0]["points"], Decimal("10.0"))
        self.assertEqual(data["results"][0]["best_position"], 5)

    def test_unknown_constructor(self):
        self.assertEqual(self.client.get("/api/f1/constructors/brabham/").status_code, 404)
