from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from f1.services import F1ResultsSyncService
from schedule.models import Event, Series
from schedule.services import ScheduleSyncService

FIRST_SEASON = 1950


class Command(BaseCommand):
    help = "Loads finished F1 seasons from Jolpica: calendar, race, qualifying and sprint results, standings."

    def add_arguments(self, parser):
        parser.add_argument("seasons", nargs="+", type=int)

    def handle(self, seasons, **options):
        current = timezone.now().year
        wrong = [season for season in seasons if not FIRST_SEASON <= season < current]
        if wrong:
            raise CommandError(f"Only finished seasons from {FIRST_SEASON} to {current - 1}, not {wrong}.")

        series = Series.objects.get(code="f1")
        results = F1ResultsSyncService(history=True)
        for season in sorted(seasons):
            run = ScheduleSyncService().sync(series, season)
            self.stdout.write(f"{season} calendar: {run.status}, created {run.created_count}")
            events = Event.objects.filter(series=series, season=season, is_cancelled=False).order_by("round")
            for event in events:
                run = results.sync_event(event)
                line = f"{season} r{event.round} {event.name}: {run.status}"
                self.stdout.write(f"{line}, {run.message}" if run.message else line)
