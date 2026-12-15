from django.core.management.base import BaseCommand, CommandError

from reports.services import ReportError, ReportService
from reports.tasks import events_to_report
from schedule.models import Event


class Command(BaseCommand):
    help = "Builds PDF race reports for F1 events that have results."

    def add_arguments(self, parser):
        parser.add_argument("--event", type=int, help="Event id, builds it even if the report is up to date.")
        parser.add_argument("--season", type=int, help="Season to build, the latest one by default.")
        parser.add_argument("--force", action="store_true", help="Rebuild reports that are up to date too.")

    def handle(self, *args, event=None, season=None, force=False, **options):
        if event:
            events = list(Event.objects.filter(pk=event, series__code="f1"))
            if not events:
                raise CommandError(f"F1 event {event} not found.")
        else:
            events = events_to_report(season, force)
        service = ReportService()
        for item in events:
            try:
                report = service.generate(item)
            except ReportError as exc:
                self.stderr.write(str(exc))
                continue
            self.stdout.write(f"{item.season} r{item.round} {item.name}: {report.size // 1024} KB")
        self.stdout.write(f"Done, {len(events)} event(s).")
