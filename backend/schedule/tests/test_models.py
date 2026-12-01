from datetime import date, datetime, timezone

from django.contrib.auth import get_user_model
from django.test import TestCase

from schedule.models import Event, Series, Session

User = get_user_model()


class SeedTests(TestCase):
    def test_eight_series_seeded(self):
        self.assertEqual(Series.objects.count(), 8)

    def test_f1_comes_from_jolpica(self):
        self.assertEqual(Series.objects.get(code="f1").source, Series.Source.JOLPICA)

    def test_dtm_league_id(self):
        self.assertEqual(Series.objects.get(code="dtm").external_id, "4438")


class SessionTests(TestCase):
    def setUp(self):
        self.event = Event.objects.create(
            series=Series.objects.get(code="dtm"),
            season=2026,
            round=1,
            name="Red Bull Ring",
            start_date=date(2026, 4, 25),
            end_date=date(2026, 4, 26),
        )

    def test_empty_start_time_is_tba(self):
        session = Session.objects.create(event=self.event, type=Session.Type.RACE, name="Race 1")
        self.assertTrue(session.is_tba)

    def test_known_start_time(self):
        session = Session.objects.create(
            event=self.event,
            type=Session.Type.RACE,
            name="Race 2",
            start_time=datetime(2026, 4, 26, 11, 30, tzinfo=timezone.utc),
        )
        self.assertFalse(session.is_tba)


class AdminTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(email="admin@example.com", password="Admin12345!")
        self.client.force_login(self.admin)

    def test_manual_gtwc_endurance_event(self):
        gtwc = Series.objects.get(code="gtwc")
        response = self.client.post(
            "/admin/schedule/event/add/",
            {
                "series": gtwc.pk,
                "season": 2026,
                "round": 1,
                "name": "Monza (Endurance Cup)",
                "start_date": "2026-04-11",
                "end_date": "2026-04-12",
                "external_id": "",
                "sessions-TOTAL_FORMS": 2,
                "sessions-INITIAL_FORMS": 0,
                "sessions-0-type": "QUALIFYING",
                "sessions-0-name": "Qualifying",
                "sessions-0-start_time_0": "2026-04-11",
                "sessions-0-start_time_1": "14:00:00",
                "sessions-1-type": "RACE",
                "sessions-1-name": "Race",
                "sessions-1-start_time_0": "",
                "sessions-1-start_time_1": "",
            },
        )
        self.assertEqual(response.status_code, 302)
        event = Event.objects.get(series=gtwc)
        self.assertEqual(event.sessions.count(), 2)
        self.assertTrue(event.sessions.get(type="RACE").is_tba)

    def test_admin_pages_open(self):
        for url in [
            "/admin/schedule/series/",
            "/admin/schedule/event/add/",
            "/admin/schedule/syncrun/",
            "/admin/accounts/user/",
            "/admin/accounts/user/add/",
            f"/admin/accounts/user/{self.admin.pk}/change/",
        ]:
            self.assertEqual(self.client.get(url).status_code, 200, url)

