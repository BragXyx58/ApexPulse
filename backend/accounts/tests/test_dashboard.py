from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import DashboardBlock, FavoriteDriver, FavoriteSeries
from analytics.tests.test_rivalry import build_season
from billing.models import Plan, Subscription
from schedule.models import Event, Series, Session

User = get_user_model()

LOCAL_CACHE = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
DEFAULT_ORDER = ["NEXT_SESSION", "LATEST_REPORT", "FAV_DRIVERS", "RIVALRY"]


def subscribe(user):
    Subscription.objects.create(
        user=user,
        plan=Plan.objects.get(code="premium_monthly"),
        next_charge_at=timezone.now() + timedelta(days=20),
    )


@override_settings(CACHES=LOCAL_CACHE)
class DashboardTestCase(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.drivers, cls.teams = build_season()
        cls.user = User.objects.create_user(email="premium@example.com", password="Verstappen33!")
        subscribe(cls.user)

    def setUp(self):
        cache.clear()
        self.client.force_authenticate(self.user)

    def dashboard(self):
        response = self.client.get("/api/me/dashboard/")
        self.assertEqual(response.status_code, 200)
        return {block["kind"]: block for block in response.data["blocks"]}

    def follow(self, *keys):
        for key in keys:
            FavoriteDriver.objects.create(user=self.user, driver=self.drivers[key])


class DashboardLayoutTests(DashboardTestCase):
    def test_free_gets_403(self):
        free = User.objects.create_user(email="free@example.com", password="Verstappen33!")
        self.client.force_authenticate(free)
        response = self.client.get("/api/me/dashboard/")
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.data["code"], "premium_required")

    def test_default_order(self):
        response = self.client.get("/api/me/dashboard/")
        self.assertEqual([block["kind"] for block in response.data["blocks"]], DEFAULT_ORDER)
        self.assertTrue(all(block["is_visible"] for block in response.data["blocks"]))

    def test_save_order(self):
        blocks = [
            {"kind": "RIVALRY", "is_visible": True},
            {"kind": "FAV_DRIVERS", "is_visible": True},
            {"kind": "NEXT_SESSION", "is_visible": True},
            {"kind": "LATEST_REPORT", "is_visible": False},
        ]
        response = self.client.put("/api/me/dashboard/", {"blocks": blocks}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([block["kind"] for block in response.data["blocks"]], [b["kind"] for b in blocks])
        hidden = response.data["blocks"][3]
        self.assertFalse(hidden["is_visible"])
        self.assertIsNone(hidden["data"])
        self.assertEqual(DashboardBlock.objects.filter(user=self.user).count(), 4)

    def test_save_again_replaces_layout(self):
        blocks = [{"kind": kind} for kind in reversed(DEFAULT_ORDER)]
        self.client.put("/api/me/dashboard/", {"blocks": blocks}, format="json")
        self.client.put("/api/me/dashboard/", {"blocks": blocks}, format="json")
        self.assertEqual(DashboardBlock.objects.filter(user=self.user).count(), 4)

    def test_every_block_is_required(self):
        blocks = [{"kind": "RIVALRY"}, {"kind": "RIVALRY"}, {"kind": "FAV_DRIVERS"}, {"kind": "NEXT_SESSION"}]
        response = self.client.put("/api/me/dashboard/", {"blocks": blocks}, format="json")
        self.assertEqual(response.status_code, 400)
        response = self.client.put("/api/me/dashboard/", {"blocks": [{"kind": "WEATHER"}]}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_new_block_is_added_to_old_layout(self):
        DashboardBlock.objects.create(user=self.user, kind="RIVALRY", position=0)
        response = self.client.get("/api/me/dashboard/")
        self.assertEqual([block["kind"] for block in response.data["blocks"]][0], "RIVALRY")
        self.assertEqual(len(response.data["blocks"]), 4)


class DashboardDataTests(DashboardTestCase):
    def test_next_session(self):
        start = timezone.now() + timedelta(days=3)
        event = Event.objects.create(
            series=Series.objects.get(code="f1"),
            season=2027,
            round=1,
            name="Australian Grand Prix",
            start_date=start.date(),
            end_date=start.date(),
        )
        Session.objects.create(event=event, type=Session.Type.FP1, name="Practice 1", start_time=start)
        data = self.dashboard()["NEXT_SESSION"]["data"]
        self.assertEqual(data["series"]["code"], "f1")
        self.assertEqual(data["session"]["type"], "FP1")

    def test_next_session_of_followed_series(self):
        FavoriteSeries.objects.create(user=self.user, series=Series.objects.get(code="dtm"))
        self.assertIsNone(self.dashboard()["NEXT_SESSION"]["data"])

    def test_latest_report(self):
        data = self.dashboard()["LATEST_REPORT"]["data"]
        self.assertEqual(data["event"]["round"], 3)

    def test_favourite_drivers(self):
        self.follow("piastri", "norris")
        data = self.dashboard()["FAV_DRIVERS"]["data"]
        self.assertEqual([row["driver"]["id"] for row in data["drivers"]], ["norris", "piastri"])
        norris = data["drivers"][0]
        self.assertEqual(norris["points"], 69)
        self.assertEqual(norris["constructor"]["id"], "mclaren")
        self.assertEqual(norris["last_race"]["event"]["round"], 3)
        self.assertEqual(norris["last_race"]["position"], 1)
        self.assertEqual([row["total"] for row in norris["progress"]], [18, 44, 69])

    def test_rivalry_of_two_favourites(self):
        self.follow("norris", "max_verstappen")
        data = self.dashboard()["RIVALRY"]["data"]
        self.assertEqual(data["a"]["driver"]["id"], "norris")
        self.assertEqual(data["b"]["driver"]["id"], "max_verstappen")
        self.assertNotIn("by_round", data)

    def test_rivalry_with_teammate(self):
        self.follow("tsunoda")
        data = self.dashboard()["RIVALRY"]["data"]
        self.assertEqual(data["b"]["driver"]["id"], "max_verstappen")

    def test_rivalry_without_favourites(self):
        self.assertIsNone(self.dashboard()["RIVALRY"]["data"])


@override_settings(CACHES=LOCAL_CACHE)
class ThemeTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.drivers, cls.teams = build_season()

    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(email="fan@example.com", password="Verstappen33!")
        self.client.force_authenticate(self.user)

    def test_premium_sets_theme(self):
        subscribe(self.user)
        response = self.client.patch("/api/me/", {"theme": "mclaren"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["theme"]["id"], "mclaren")
        self.user.refresh_from_db()
        self.assertEqual(self.user.theme_constructor, self.teams["mclaren"])

    def test_premium_resets_theme(self):
        subscribe(self.user)
        self.user.theme_constructor = self.teams["mclaren"]
        self.user.save()
        response = self.client.patch("/api/me/", {"theme": None}, format="json")
        self.assertIsNone(response.data["theme"])

    def test_free_cannot_set_theme(self):
        response = self.client.patch("/api/me/", {"theme": "mclaren"}, format="json")
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.data["code"], "premium_required")

    def test_theme_is_kept_after_premium_ends(self):
        self.user.theme_constructor = self.teams["red_bull"]
        self.user.save()
        self.assertIsNone(self.client.get("/api/me/").data["theme"])
        self.user.refresh_from_db()
        self.assertEqual(self.user.theme_constructor, self.teams["red_bull"])

    def test_unknown_team(self):
        subscribe(self.user)
        self.assertEqual(self.client.patch("/api/me/", {"theme": "brabham"}, format="json").status_code, 400)
