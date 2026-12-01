import csv
from datetime import date

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from schedule.models import Circuit, Event, Series, Session
from schedule.providers import normalize_country, parse_utc

COLUMNS = ["series", "season", "round", "event", "start_date", "end_date", "circuit", "country", "session", "type", "start_utc"]


class Command(BaseCommand):
    help = "Imports events that are not in any API (GTWC Endurance Cup) from a CSV file, the same way as manual input in admin."

    def add_arguments(self, parser):
        parser.add_argument("path")
        parser.add_argument("--dry-run", action="store_true")

    def handle(self, path, dry_run=False, **options):
        try:
            with open(path, encoding="utf-8-sig", newline="") as file:
                rows = list(csv.DictReader(file))
        except OSError as exc:
            raise CommandError(exc)

        if not rows or set(COLUMNS) - set(rows[0]):
            raise CommandError("Columns must be: " + ",".join(COLUMNS))

        stats = {"events": 0, "sessions": 0, "updated": 0}
        with transaction.atomic():
            for number, row in enumerate(rows, start=2):
                try:
                    self.import_row(row, stats)
                except (ValueError, Series.DoesNotExist) as exc:
                    raise CommandError(f"line {number}: {exc}")
            if dry_run:
                transaction.set_rollback(True)

        prefix = "Dry run, nothing saved. " if dry_run else ""
        self.stdout.write(self.style.SUCCESS(
            f"{prefix}New events: {stats['events']}, new sessions: {stats['sessions']}, updated: {stats['updated']}"
        ))

    def import_row(self, row, stats):
        row = {key: (value or "").strip() for key, value in row.items()}
        series = Series.objects.get(code=row["series"])
        session_type = row["type"].upper()
        if session_type not in Session.Type.values:
            raise ValueError(f"unknown session type {row['type']}")

        circuit = None
        if row["circuit"]:
            circuit = Circuit.objects.filter(name=row["circuit"]).first()
            if circuit is None:
                circuit = Circuit.objects.create(name=row["circuit"], country=normalize_country(row["country"]))

        values = {
            "round": int(row["round"]),
            "start_date": date.fromisoformat(row["start_date"]),
            "end_date": date.fromisoformat(row["end_date"]),
            "circuit": circuit,
        }
        event = Event.objects.filter(
            series=series, season=int(row["season"]), name=row["event"], external_id=""
        ).first()
        if event is None:
            event = Event.objects.create(series=series, season=int(row["season"]), name=row["event"], **values)
            stats["events"] += 1
        elif self.apply(event, values):
            event.save()
            stats["updated"] += 1

        if not row["session"]:
            return
        values = {"type": session_type, "start_time": parse_utc(row["start_utc"])}
        session = event.sessions.filter(name=row["session"], external_id="").first()
        if session is None:
            Session.objects.create(event=event, name=row["session"], **values)
            stats["sessions"] += 1
        elif self.apply(session, values):
            session.save()
            stats["updated"] += 1

    @staticmethod
    def apply(obj, values):
        changed = [name for name, value in values.items() if getattr(obj, name) != value]
        for name in changed:
            setattr(obj, name, values[name])
        return bool(changed)
