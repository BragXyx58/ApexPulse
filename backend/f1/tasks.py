from datetime import timedelta

from celery import shared_task
from django.core.cache import cache
from django.utils import timezone

from schedule.models import Event, Session, SyncRun

from .models import SessionResult
from .services import F1ResultsSyncService

RESYNC_DAYS = 3
MAX_EVENTS = 8
LOCK = "sync_f1_results:running"
LOCK_TIMEOUT = 60 * 60


def events_to_sync(today, season=None):
    events = Event.objects.filter(
        series__code="f1", season=season or today.year, is_cancelled=False, end_date__lt=today
    ).order_by("start_date")
    finished = set(
        SessionResult.objects.filter(session__event__in=events, session__type=Session.Type.RACE).values_list(
            "session__event_id", flat=True
        )
    )
    recent = today - timedelta(days=RESYNC_DAYS)
    return [
        event
        for event in events
        if event.pk not in finished or event.end_date >= recent or last_status(event) != SyncRun.Status.OK
    ]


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
    events = events_to_sync(timezone.now().date(), season)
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
