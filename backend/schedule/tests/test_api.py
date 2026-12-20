from datetime import date, datetime, timedelta, timezone
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import override_settings
from django.utils import timezone as dj_timezone
from rest_framework.test import APITestCase

from accounts.models import FavoriteSeries
from billing.models import Plan, Subscription
from f1.models import Constructor, Driver
from schedule.ics import fold
from schedule.models import Circuit, Event, Series, Session
from schedule.views import IcsFeedThrottle

User = get_user_model()

LOCAL_CACHE = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}


def make_event(code, start, name=None, days=2, sessions=(("RACE", "Race", 14),), **extra):
    event = Event.objects.create(
        series=Series.objects.get(code=code),
        season=start.year,
        round=1,
        name=name or f"{code} {start}",
        start_date=start,
        end_date=start + timedelta(days=days),
        **extra,
    )
    for session_type, session_name, hour in sessions:
        start_time = None
        if hour is not None:
            start_time = datetime(start.year, start.month, start.day, hour, tzinfo=timezone.utc) + timedelta(days=days)
        Session.objects.create(event=event, type=session_type, name=session_name, start_time=start_time)
    return event


@override_settings(CACHES=LOCAL_CACHE)
class ApiTestCase(APITestCase):
    def setUp(self):
        cache.clear()

    def sign_in(self, email="max@example.com", favorites=()):
        user = User.objects.create_user(email=email, password="Verstappen33!")
        for code in favorites:
            FavoriteSeries.objects.create(user=user, series=Series.objects.get(code=code))
        self.client.force_authenticate(user)
        return user


class SeriesTests(ApiTestCase):
    def test_list(self):
        Series.objects.filter(code="imsa").update(is_active=False)
        data = self.client.get("/api/series/").data
        self.assertEqual(len(data), 7)
        self.assertEqual(data[0], {"code": "f1", "name": "F1", "color": "#e8392b", "logo_url": ""})


class CalendarTests(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.f1 = make_event("f1", date(2026, 3, 6), name="Australian Grand Prix")
        self.wec = make_event("wec", date(2026, 3, 20))
        self.dtm = make_event("dtm", date(2026, 4, 25), sessions=(("RACE", "Race 1", None),))

    def get(self, **params):
        return self.client.get("/api/calendar/", params)

    def names(self, response):
        return [event["name"] for event in response.data]

    def test_guest_sees_all_series(self):
        response = self.get(**{"from": "2026-03-01", "to": "2026-04-30"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 3)

    def test_period_overlap(self):
        response = self.get(**{"from": "2026-03-08", "to": "2026-03-10"})
        self.assertEqual(self.names(response), ["Australian Grand Prix"])

    def test_series_filter(self):
        response = self.get(**{"from": "2026-03-01", "to": "2026-04-30", "series": "wec,dtm"})
        self.assertEqual([event["series"] for event in response.data], ["wec", "dtm"])

    def test_user_gets_favorites_by_default(self):
        self.sign_in(favorites=["dtm"])
        response = self.get(**{"from": "2026-03-01", "to": "2026-04-30"})
        self.assertEqual([event["series"] for event in response.data], ["dtm"])

    def test_explicit_series_beats_favorites(self):
        self.sign_in(favorites=["dtm"])
        response = self.get(**{"from": "2026-03-01", "to": "2026-04-30", "series": "f1"})
        self.assertEqual([event["series"] for event in response.data], ["f1"])

    def test_user_without_favorites_sees_all(self):
        self.sign_in()
        self.assertEqual(len(self.get(**{"from": "2026-03-01", "to": "2026-04-30"}).data), 3)

    def test_tba_session(self):
        response = self.get(**{"from": "2026-04-01", "to": "2026-04-30"})
        session = response.data[0]["sessions"][0]
        self.assertIsNone(session["start_time"])
        self.assertTrue(session["is_tba"])

    def test_times_in_utc(self):
        response = self.get(**{"from": "2026-03-01", "to": "2026-03-10"})
        self.assertEqual(response.data[0]["sessions"][0]["start_time"], "2026-03-08T14:00:00Z")

    def test_default_period_starts_today(self):
        today = dj_timezone.now().date()
        make_event("imsa", today + timedelta(days=5), name="Soon")
        make_event("imsa", today + timedelta(days=60), name="Later")
        self.assertEqual(self.names(self.get()), ["Soon"])

    def test_bad_params(self):
        self.assertEqual(self.get(**{"from": "yesterday"}).status_code, 400)
        self.assertIn("to", self.get(**{"from": "2026-03-01", "to": "2026-02-01"}).data["fields"])
        self.assertIn("to", self.get(**{"from": "2026-01-01", "to": "2027-06-01"}).data["fields"])
        self.assertIn("series", self.get(series="nascar").data["fields"])

    def test_query_count_does_not_grow(self):
        for day in range(1, 20):
            make_event("imsa", date(2026, 5, day), sessions=(("FP1", "Practice", 9), ("RACE", "Race", 14)))
        with self.assertNumQueries(2):
            self.get(**{"from": "2026-05-01", "to": "2026-05-31"})


class EventTests(ApiTestCase):
    def test_event_page(self):
        circuit = Circuit.objects.create(name="Albert Park", locality="Melbourne", country="Australia")
        event = make_event(
            "f1",
            date(2026, 3, 6),
            circuit=circuit,
            sessions=(("RACE", "Race", 4), ("FP1", "Practice 1", 1), ("QUALIFYING", "Qualifying", None)),
        )
        data = self.client.get(f"/api/events/{event.pk}/").data
        self.assertEqual(data["series"]["code"], "f1")
        self.assertEqual(data["circuit"]["country"], "Australia")
        self.assertEqual([s["name"] for s in data["sessions"]], ["Practice 1", "Race", "Qualifying"])

    def test_unknown_event(self):
        response = self.client.get("/api/events/999/")
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.data["code"], "not_found")


class SearchTests(ApiTestCase):
    def setUp(self):
        super().setUp()
        circuit = Circuit.objects.create(name="Autodromo Nazionale Monza", locality="Monza", country="Italy")
        make_event("f1", date(2026, 9, 4), name="Italian Grand Prix", circuit=circuit)
        make_event("wec", date(2026, 11, 6), name="6 Hours of Monza", circuit=circuit)
        make_event("dtm", date(2026, 4, 25), name="Red Bull Ring")

    def test_by_name_and_place(self):
        data = self.client.get("/api/search/", {"q": "monza"}).data
        self.assertEqual([e["name"] for e in data["events"]], ["6 Hours of Monza", "Italian Grand Prix"])
        self.assertEqual(len(self.client.get("/api/search/", {"q": "Italy"}).data["events"]), 2)

    def test_short_query(self):
        empty = {"events": [], "drivers": [], "constructors": []}
        self.assertEqual(self.client.get("/api/search/", {"q": "m"}).data, empty)

    def test_drivers_and_teams_only_for_accounts(self):
        Driver.objects.create(jolpica_id="norris", code="NOR", first_name="Lando", last_name="Norris")
        Constructor.objects.create(jolpica_id="red_bull", name="Red Bull")
        self.assertEqual(self.client.get("/api/search/", {"q": "nor"}).data["drivers"], [])
        self.sign_in()
        self.assertEqual([d["id"] for d in self.client.get("/api/search/", {"q": "nor"}).data["drivers"]], ["norris"])
        teams = self.client.get("/api/search/", {"q": "red bull"}).data
        self.assertEqual(([c["id"] for c in teams["constructors"]], len(teams["events"])), (["red_bull"], 1))


class IcsLinkTests(ApiTestCase):
    def test_guest(self):
        self.assertEqual(self.client.get("/api/me/ics/").status_code, 401)

    def test_link(self):
        user = self.sign_in()
        url = self.client.get("/api/me/ics/").data["url"]
        self.assertEqual(url, f"http://testserver/api/ics/{user.ics_token}.ics")

    def test_regenerate(self):
        user = self.sign_in()
        old = user.ics_token
        url = self.client.post("/api/me/ics/regenerate/").data["url"]
        user.refresh_from_db()
        self.assertNotEqual(user.ics_token, old)
        self.assertIn(str(user.ics_token), url)
        self.assertEqual(self.client.get(f"/api/ics/{old}.ics").status_code, 404)


class IcsFeedTests(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.user = self.sign_in(favorites=["wec", "f1", "dtm", "imsa"])
        self.client.force_authenticate(None)
        soon = dj_timezone.now().date() + timedelta(days=7)
        circuit = Circuit.objects.create(name="Circuit de Spa-Francorchamps", country="Belgium")
        make_event("wec", soon, name="6 Hours of Spa", circuit=circuit)
        make_event("f1", soon, name="Belgian Grand Prix", sessions=(("FP1", "Practice 1", 11), ("QUALIFYING", "Qualifying", None)))
        make_event("dtm", soon, name="Spa, Race; Weekend", is_cancelled=True)
        make_event("imsa", soon, name="Should not be there")
        make_event("motogp", soon, name="Not a favorite")

    def feed(self, token=None):
        return self.client.get(f"/api/ics/{token or self.user.ics_token}.ics")

    def test_feed(self):
        response = self.feed()
        body = response.content.decode()
        self.assertEqual(response["Content-Type"], "text/calendar; charset=utf-8")
        self.assertTrue(body.startswith("BEGIN:VCALENDAR\r\n"))
        self.assertIn("SUMMARY:WEC · 6 Hours of Spa: Race", body)
        self.assertIn("LOCATION:Circuit de Spa-Francorchamps\\, Belgium", body)
        self.assertIn("TRIGGER:-PT15M", body)
        self.assertNotIn("DTEND", body)

    def test_only_first_three_favorites(self):
        body = self.feed().content.decode()
        self.assertNotIn("Should not be there", body)
        self.assertNotIn("Not a favorite", body)

    def test_premium_gets_every_favorite(self):
        Subscription.objects.create(
            user=self.user,
            plan=Plan.objects.get(code="premium_monthly"),
            next_charge_at=dj_timezone.now() + timedelta(days=20),
        )
        body = self.feed().content.decode()
        self.assertIn("Should not be there", body)
        self.assertNotIn("Not a favorite", body)

    def test_tba_sessions_are_left_out(self):
        body = self.feed().content.decode()
        self.assertIn("Belgian Grand Prix: Practice 1", body)
        self.assertNotIn("Belgian Grand Prix: Qualifying", body)

    def test_cancelled_and_escaping(self):
        body = self.feed().content.decode().replace("\r\n ", "")
        self.assertIn("SUMMARY:DTM · Spa\\, Race\\; Weekend: Race", body)
        self.assertIn("STATUS:CANCELLED", body)

    def test_lines_are_folded(self):
        for line in self.feed().content.split(b"\r\n"):
            self.assertLessEqual(len(line), 75)

    def test_long_lines_are_folded_by_bytes(self):
        line = "SUMMARY:" + "Гран-прі Мехіко · " * 6
        folded = fold(line)
        parts = folded.split("\r\n")
        self.assertGreater(len(parts), 1)
        self.assertTrue(all(len(part.encode()) <= 75 for part in parts))
        self.assertEqual(folded.replace("\r\n ", ""), line)

    def test_unknown_token(self):
        response = self.client.get("/api/ics/00000000-0000-0000-0000-000000000000.ics")
        self.assertEqual(response.status_code, 404)

    def test_limit_is_per_feed_not_per_ip(self):
        other = User.objects.create_user(email="other@example.com", password="Verstappen33!")
        with mock.patch.object(IcsFeedThrottle, "rate", "2/min", create=True):
            self.assertEqual(self.feed().status_code, 200)
            self.assertEqual(self.feed().status_code, 200)
            self.assertEqual(self.feed().status_code, 429)
            self.assertEqual(self.feed(other.ics_token).status_code, 200)
