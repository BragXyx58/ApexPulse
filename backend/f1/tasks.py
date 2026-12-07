from datetime import timedelta

from celery import shared_task
from django.core.cache import cache
from django.utils import timezone

from schedule.models import Event, Session, SyncRun

from .models import Lap, SessionResult
from .services import F1ResultsSyncService
from .telemetry import TelemetrySyncService

RESYNC_DAYS = 3
RESULTS_DELAY = timedelta(hours=3)
MAX_EVENTS = 8
LOCK = "sync_f1_results:running"
LOCK_TIMEOUT = 60 * 60
TELEMETRY_LOCK = "sync_f1_telemetry:running"
TELEMETRY_DELAY = timedelta(hours=4)
MAX_SESSIONS = 10


def events_to_sync(now, season=None):
    today = now.date()
    events = Event.objects.filter(
        series__code="f1", season=season or today.year, is_cancelled=False, start_date__lte=today
    ).order_by("start_date")
    races = dict(
        Session.objects.filter(event__in=events, type=Session.Type.RACE, start_time__isnull=False).values_list(
            "event_id", "start_time"
        )
    )
    finished = set(
        SessionResult.objects.filter(session__event__in=events, session__type=Session.Type.RACE).values_list(
            "session__event_id", flat=True
        )
    )
    recent = today - timedelta(days=RESYNC_DAYS)
    return [
        event
        for event in events
        if race_is_over(event, races.get(event.pk), now)
        and (event.pk not in finished or event.end_date >= recent or last_status(event) != SyncRun.Status.OK)
    ]


def race_is_over(event, race_start, now):
    if race_start is None:
        return event.end_date < now.date()
    return race_start + RESULTS_DELAY <= now


def last_status(event):
    run = SyncRun.objects.filter(task=f"sync_f1_results {event.season} r{event.round}").first()
    return run.status if run else None


@shared_task
def sync_f1_results(season=None):
    if not cache.add(LOCK, True, LOCK_TIMEOUT):
        return "f1 results: already running"
    try:
        return run_sync(season)
    finally:
        cache.delete(LOCK)


def run_sync(season):
    events = events_to_sync(timezone.now(), season)
    if not events:
        return "f1 results: nothing to sync"
    service = F1ResultsSyncService()
    lines = []
    for event in events[:MAX_EVENTS]:
        run = service.sync_event(event)
        lines.append(f"r{event.round} {run.status}, created {run.created_count}, updated {run.updated_count}")
    if len(events) > MAX_EVENTS:
        lines.append(f"{len(events) - MAX_EVENTS} more next time")
    return "f1 results: " + "; ".join(lines)


def sessions_for_telemetry(now, season=None):
    sessions = (
        Session.objects.filter(
            event__series__code="f1",
            event__season=season or now.year,
            event__is_cancelled=False,
            type__in=[Session.Type.RACE, Session.Type.SPRINT],
            openf1_session_key__isnull=False,
            start_time__lt=now - TELEMETRY_DELAY,
        )
        .select_related("event")
        .order_by("start_time")
    )
    with_laps = set(Lap.objects.filter(session__in=sessions).values_list("session_id", flat=True))
    recent = now - timedelta(days=RESYNC_DAYS)
    return [
        session
        for session in sessions
        if session.pk not in with_laps
        or (session.start_time > recent and telemetry_status(session) != SyncRun.Status.OK)
    ]


def telemetry_status(session):
    event = session.event
    run = SyncRun.objects.filter(task=f"sync_f1_telemetry {event.season} r{event.round} {session.type}").first()
    return run.status if run else None


@shared_task
def sync_f1_telemetry(season=None):
    if not cache.add(TELEMETRY_LOCK, True, LOCK_TIMEOUT):
        return "f1 telemetry: already running"
    try:
        return run_telemetry(season)
    finally:
        cache.delete(TELEMETRY_LOCK)


def run_telemetry(season):
    sessions = sessions_for_telemetry(timezone.now(), season)
    if not sessions:
        return "f1 telemetry: nothing to sync"
    service = TelemetrySyncService()
    lines = []
    for session in sessions[:MAX_SESSIONS]:
        run = service.sync_session(session)
        lines.append(
            f"r{session.event.round} {session.type} {run.status}, "
            f"created {run.created_count}, updated {run.updated_count}"
        )
    if len(sessions) > MAX_SESSIONS:
        lines.append(f"{len(sessions) - MAX_SESSIONS} more next time")
    return "f1 telemetry: " + "; ".join(lines)
