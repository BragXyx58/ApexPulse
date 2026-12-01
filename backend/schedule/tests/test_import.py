import tempfile
from io import StringIO
from pathlib import Path

from django.conf import settings
from django.core.management import CommandError, call_command
from django.test import TestCase

from schedule.models import Circuit, Event, Series

ENDURANCE = settings.BASE_DIR / "fixtures" / "manual" / "gtwc-endurance-2026.csv"


class ImportEventsTests(TestCase):
    def run_import(self, path, *args):
        out = StringIO()
        call_command("import_events", str(path), *args, stdout=out)
        return out.getvalue()

    def write(self, text):
        with tempfile.NamedTemporaryFile("w", suffix=".csv", encoding="utf-8", delete=False) as file:
            file.write(text)
        path = Path(file.name)
        self.addCleanup(path.unlink)
        return path

    def test_gtwc_endurance_file(self):
        output = self.run_import(ENDURANCE)
        events = Event.objects.filter(series__code="gtwc", season=2026)
        self.assertEqual(events.count(), 5)
        self.assertTrue(all(event.external_id == "" for event in events))
        spa = events.get(round=3)
        self.assertEqual(spa.sessions.count(), 4)
        self.assertEqual(spa.sessions.get(name="Race").start_time.isoformat(), "2026-06-27T14:30:00+00:00")
        self.assertEqual(spa.circuit.country, "Belgium")
        self.assertIn("New events: 5, new sessions: 16", output)

    def test_second_import_changes_nothing(self):
        self.run_import(ENDURANCE)
        output = self.run_import(ENDURANCE)
        self.assertIn("New events: 0, new sessions: 0, updated: 0", output)

    def test_time_added_later(self):
        self.run_import(ENDURANCE)
        path = self.write(
            "series,season,round,event,start_date,end_date,circuit,country,session,type,start_utc\n"
            "gtwc,2026,2,Monza (Endurance Cup),2026-05-30,2026-05-31,Monza Circuit,Italy,Race,RACE,2026-05-31T14:00:00Z\n"
            "gtwc,2026,2,Monza (Endurance Cup),2026-05-30,2026-05-31,Monza Circuit,Italy,Warm Up,OTHER,\n"
        )
        output = self.run_import(path)
        monza = Event.objects.get(name="Monza (Endurance Cup)")
        self.assertEqual(monza.sessions.get(name="Race").start_time.hour, 14)
        self.assertTrue(monza.sessions.get(name="Warm Up").is_tba)
        self.assertEqual(monza.sessions.count(), 5)
        self.assertIn("new sessions: 1, updated: 1", output)

    def test_country_is_unified(self):
        path = self.write(
            "series,season,round,event,start_date,end_date,circuit,country,session,type,start_utc\n"
            "gtwc,2026,9,Test,2026-05-01,2026-05-01,Test Track,USA,Race,RACE,\n"
        )
        self.run_import(path)
        self.assertEqual(Circuit.objects.get(name="Test Track").country, "United States")

    def test_existing_circuit_is_reused(self):
        Circuit.objects.create(name="Monza Circuit", tsdb_venue_id="27575")
        self.run_import(ENDURANCE)
        self.assertEqual(Circuit.objects.filter(name="Monza Circuit").count(), 1)

    def test_dry_run(self):
        output = self.run_import(ENDURANCE, "--dry-run")
        self.assertFalse(Event.objects.filter(series__code="gtwc").exists())
        self.assertIn("Dry run", output)

    def test_bad_type_stops_everything(self):
        path = self.write(
            "series,season,round,event,start_date,end_date,circuit,country,session,type,start_utc\n"
            "gtwc,2026,1,Paul Ricard (Endurance Cup),2026-04-11,2026-04-12,,,Race,RACE,\n"
            "gtwc,2026,2,Monza (Endurance Cup),2026-05-30,2026-05-31,,,Race,ENDURO,\n"
        )
        with self.assertRaisesMessage(CommandError, "line 3"):
            self.run_import(path)
        self.assertFalse(Event.objects.filter(series__code="gtwc").exists())

    def test_unknown_series(self):
        path = self.write(
            "series,season,round,event,start_date,end_date,circuit,country,session,type,start_utc\n"
            "nascar,2026,1,Daytona,2026-02-15,2026-02-15,,,Race,RACE,\n"
        )
        with self.assertRaisesMessage(CommandError, "line 2"):
            self.run_import(path)
        self.assertEqual(Series.objects.count(), 8)
