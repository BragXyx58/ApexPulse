from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from f1.models import Lap
from f1.services import F1ResultsSyncService
from f1.telemetry import OPENF1_FIRST_SEASON, TelemetrySyncService
from schedule.models import Event, Session


class Command(BaseCommand):
    help = "Loads laps, stints, pit stops and race control from OpenF1 for races and sprints of finished seasons."

    def add_arguments(self, parser):
        parser.add_argument("seasons", nargs="+", type=int)

    def handle(self, seasons, **options):
        current = timezone.now().year
        wrong = [season for season in seasons if not OPENF1_FIRST_SEASON <= season < current]
        if wrong:
            raise CommandError(f"OpenF1 has finished seasons from {OPENF1_FIRST_SEASON} to {current - 1}, not {wrong}.")

        sessions = Session.objects.filter(
            event__series__code="f1",
            event__season__in=seasons,
            event__is_cancelled=False,
            type__in=[Session.Type.RACE, Session.Type.SPRINT],
        ).exclude(pk__in=Lap.objects.values("session_id"))

        unlinked = Event.objects.filter(sessions__in=sessions.filter(openf1_session_key__isnull=True)).distinct()
        if unlinked:
            results = F1ResultsSyncService(history=True)
            for event in unlinked:
                results.link_sessions(event)
        for session in sessions.filter(openf1_session_key__isnull=True).select_related("event"):
            self.stdout.write(f"{session.event.season} r{session.event.round} {session.type}: no OpenF1 session found")

        service = TelemetrySyncService()
        todo = sessions.filter(openf1_session_key__isnull=False).select_related("event").order_by("start_time")
        for session in todo:
            run = service.sync_session(session)
            line = f"{session.event.season} r{session.event.round} {session.type}: {run.status}"
            self.stdout.write(f"{line}, {run.message}" if run.message else line)
        if not todo:
            self.stdout.write("Nothing to load.")
