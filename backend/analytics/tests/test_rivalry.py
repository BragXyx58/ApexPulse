from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import override_settings
from django.utils import timezone as dj_timezone
from rest_framework.test import APITestCase

from analytics.rivalry import RivalryService
from billing.models import Plan, Subscription
from f1.models import Constructor, ConstructorStanding, Driver, DriverSeason, DriverStanding, SessionResult
from f1.stats import DriverStatsService
from schedule.models import Event, Series, Session

User = get_user_model()

LOCAL_CACHE = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}

DRIVERS = {
    "norris": ("NOR", "Lando", "Norris", "mclaren"),
    "piastri": ("PIA", "Oscar", "Piastri", "mclaren"),
    "max_verstappen": ("VER", "Max", "Verstappen", "red_bull"),
    "tsunoda": ("TSU", "Yuki", "Tsunoda", "red_bull"),
}
TEAMS = {"mclaren": "McLaren", "red_bull": "Red Bull"}

ROUNDS = [
    {
        "QUALIFYING": ["norris", "piastri", "max_verstappen", "tsunoda"],
        "RACE": [("max_verstappen", 1, 25), ("norris", 2, 18), ("piastri", 3, 15), ("tsunoda", 10, 1)],
        "standings": {"max_verstappen": 25, "norris": 18, "piastri": 15, "tsunoda": 1},
    },
    {
        "QUALIFYING": ["piastri", "norris", "max_verstappen", "tsunoda"],
        "SPRINT": [("norris", 1, 8), ("piastri", 2, 7), ("max_verstappen", 3, 6), ("tsunoda", 8, 1)],
        "RACE": [("piastri", 1, 25), ("norris", 2, 18), ("max_verstappen", 3, 15), ("tsunoda", None, 0)],
        "standings": {"piastri": 47, "max_verstappen": 46, "norris": 44, "tsunoda": 2},
    },
    {
        "QUALIFYING": ["max_verstappen", "norris", "piastri", "tsunoda"],
        "RACE": [("norris", 1, 25), ("max_verstappen", 2, 18), ("tsunoda", 5, 10), ("piastri", None, 0)],
        "standings": {"norris": 69, "max_verstappen": 64, "piastri": 47, "tsunoda": 12},
    },
]


def build_season(season=2026):
    series = Series.objects.get(code="f1")
    teams = {key: Constructor.objects.create(jolpica_id=key, name=name) for key, name in TEAMS.items()}
    drivers = {
        key: Driver.objects.create(jolpica_id=key, code=code, first_name=first, last_name=last)
        for key, (code, first, last, _) in DRIVERS.items()
    }
    start = date(season, 3, 8)
    for number, data in enumerate(ROUNDS, start=1):
        day = start + timedelta(days=14 * (number - 1))
        event = Event.objects.create(
            series=series, season=season, round=number, name=f"Round {number}", start_date=day, end_date=day
        )
        for hour, kind in enumerate(["QUALIFYING", "SPRINT", "RACE"]):
            if kind not in data:
                continue
            session = Session.objects.create(
                event=event,
                type=kind,
                name=kind.title(),
                start_time=datetime(day.year, day.month, day.day, 12 + hour, tzinfo=timezone.utc),
            )
            rows = data[kind]
            if kind == "QUALIFYING":
                rows = [(key, place, 0) for place, key in enumerate(rows, start=1)]
            for key, position, points in rows:
                SessionResult.objects.create(
                    session=session,
                    driver=drivers[key],
                    constructor=teams[DRIVERS[key][3]],
                    position=position,
                    position_text=str(position) if position else "R",
                    points=points,
                )
        for position, (key, points) in enumerate(data["standings"].items(), start=1):
            wins = sum(1 for previous in ROUNDS[:number] for row in previous["RACE"] if row[0] == key and row[1] == 1)
            DriverStanding.objects.create(event=event, driver=drivers[key], position=position, points=points, wins=wins)
        totals = {}
        for key, points in data["standings"].items():
            team = DRIVERS[key][3]
            totals[team] = totals.get(team, 0) + points
        for position, (team, points) in enumerate(sorted(totals.items(), key=lambda row: -row[1]), start=1):
            ConstructorStanding.objects.create(event=event, constructor=teams[team], position=position, points=points)
    return drivers, teams


@override_settings(CACHES=LOCAL_CACHE)
class RivalryTestCase(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.drivers, cls.teams = build_season()
        cls.free = User.objects.create_user(email="free@example.com", password="Verstappen33!")
        cls.premium = User.objects.create_user(email="premium@example.com", password="Verstappen33!")
        Subscription.objects.create(
            user=cls.premium,
            plan=Plan.objects.get(code="premium_monthly"),
            next_charge_at=dj_timezone.now() + timedelta(days=20),
        )

    def setUp(self):
        cache.clear()
        self.client.force_authenticate(self.premium)

    def rivalry(self, **params):
        return self.client.get("/api/f1/rivalry/", params)


class RivalryServiceTests(RivalryTestCase):
    def test_drivers(self):
        data = RivalryService().compare_drivers(self.drivers["norris"], self.drivers["piastri"], 2026)
        self.assertEqual(data["head_to_head"]["points"], [Decimal(69), Decimal(47)])
        self.assertEqual(data["head_to_head"]["wins"], [1, 1])
        self.assertEqual(data["head_to_head"]["qualifying"], [2, 1])
        self.assertEqual(data["head_to_head"]["finish"], [2, 1])
        self.assertEqual(data["a"]["position"], 1)
        self.assertEqual(data["b"]["constructor"]["id"], "mclaren")
        self.assertEqual(data["rounds"], {"from": 1, "to": 3})

    def test_gap_by_round(self):
        data = RivalryService().compare_drivers(self.drivers["norris"], self.drivers["piastri"], 2026)
        self.assertEqual([row["gap"] for row in data["by_round"]], [3, -6, 25])
        self.assertEqual([row["total"] for row in data["by_round"]], [3, -3, 22])

    def test_teams(self):
        data = RivalryService().compare_teams(self.teams["mclaren"], self.teams["red_bull"], 2026)
        self.assertEqual(data["head_to_head"]["points"], [Decimal(116), Decimal(76)])
        self.assertEqual(data["head_to_head"]["wins"], [2, 1])
        self.assertEqual(data["head_to_head"]["qualifying"], [2, 1])
        self.assertEqual(data["head_to_head"]["finish"], [2, 1])
        self.assertEqual(data["a"]["position"], 1)

    def test_teammate_and_leader(self):
        service = RivalryService()
        self.assertEqual(service.teammate_of(self.drivers["tsunoda"], 2026), self.drivers["max_verstappen"])
        self.assertEqual(service.leader(2026), self.drivers["norris"])

    def test_no_teammate_without_results(self):
        rookie = Driver.objects.create(jolpica_id="lindblad", first_name="Arvid", last_name="Lindblad")
        self.assertIsNone(RivalryService().teammate_of(rookie, 2026))


class RivalryApiTests(RivalryTestCase):
    def test_free_gets_403(self):
        self.client.force_authenticate(self.free)
        response = self.rivalry(a="norris", b="piastri")
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.data["code"], "premium_required")

    def test_drivers(self):
        response = self.rivalry(a="norris", b="max_verstappen", season=2026)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["kind"], "drivers")
        self.assertEqual(response.data["b"]["driver"]["id"], "max_verstappen")
        self.assertEqual(response.data["suggestions"]["teammate"]["id"], "piastri")
        self.assertEqual(response.data["suggestions"]["leader"]["id"], "norris")
        self.assertEqual(len(response.data["by_round"]), 3)

    def test_teammate_when_b_is_missing(self):
        response = self.rivalry(a="norris")
        self.assertEqual(response.data["b"]["driver"]["id"], "piastri")
        self.assertEqual(response.data["season"], 2026)

    def test_teams(self):
        response = self.rivalry(kind="teams", a="mclaren", b="red_bull")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["a"]["constructor"]["id"], "mclaren")
        self.assertNotIn("suggestions", response.data)

    def test_teams_need_b(self):
        self.assertEqual(self.rivalry(kind="teams", a="mclaren").status_code, 400)

    def test_same_driver(self):
        self.assertEqual(self.rivalry(a="norris", b="norris").status_code, 400)

    def test_unknown_driver(self):
        self.assertEqual(self.rivalry(a="norris", b="senna").status_code, 404)

    def test_bad_params(self):
        self.assertEqual(self.rivalry(kind="cars", a="norris").status_code, 400)
        self.assertEqual(self.rivalry(a="norris", season="last").status_code, 400)
        self.assertEqual(self.rivalry().status_code, 400)

    def test_season_without_data(self):
        response = self.rivalry(a="norris", b="piastri", season=2019)
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.data["rounds"])
        self.assertEqual(response.data["by_round"], [])


class DriverStatsTests(RivalryTestCase):
    def test_free_gets_403(self):
        self.client.force_authenticate(self.free)
        self.assertEqual(self.client.get("/api/f1/drivers/norris/stats/").status_code, 403)

    def test_progress(self):
        response = self.client.get("/api/f1/drivers/norris/stats/")
        self.assertEqual(response.status_code, 200)
        progress = response.data["progress"]
        self.assertEqual([row["points"] for row in progress], [18, 26, 25])
        self.assertEqual([row["total"] for row in progress], [18, 44, 69])
        self.assertEqual([row["position"] for row in progress], [2, 3, 1])

    def test_stats(self):
        stats = DriverStatsService().season_stats(self.drivers["piastri"], 2026)
        self.assertEqual(stats["wins"], 1)
        self.assertEqual(stats["poles"], 1)
        self.assertEqual(stats["dnfs"], 1)
        self.assertEqual(stats["best_finish"], 1)

    def test_career(self):
        driver = self.drivers["norris"]
        DriverSeason.objects.create(driver=driver, season=2025, team_name="McLaren", position=2, points=400, wins=7)
        DriverSeason.objects.create(driver=driver, season=2024, team_name="McLaren", position=2, points=374, wins=3)
        DriverSeason.objects.create(driver=driver, season=2023, team_name="McLaren", position=1, points=420, wins=9)
        career = self.client.get("/api/f1/drivers/norris/stats/").data["career"]
        self.assertEqual([row["season"] for row in career["by_season"]], [2025, 2024, 2023])
        self.assertEqual(career["wins"], 19)
        self.assertEqual(career["titles"], 1)

    def test_unknown_driver(self):
        self.assertEqual(self.client.get("/api/f1/drivers/senna/stats/").status_code, 404)
