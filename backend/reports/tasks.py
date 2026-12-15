import logging

from celery import shared_task
from django.core.cache import cache

from f1.stats import latest_season
from schedule.models import Event, Session, SyncRun

from .services import ReportService

logger = logging.getLogger(__name__)

MAX_REPORTS = 5
LOCK = "build_race_reports:running"
LOCK_TIMEOUT = 30 * 60


def last_sync(event):
    tasks = [
        f"sync_f1_results {event.season} r{event.round}",
        f"sync_f1_telemetry {event.season} r{event.round} {Session.Type.RACE}",
    ]
    run = SyncRun.objects.filter(task__in=tasks, finished_at__isnull=False).order_by("-finished_at").first()
    return run.finished_at if run else None


def events_to_report(season=None, force=False):
    events = (
        Event.objects.filter(
            series__code="f1",
            season=season or latest_season(),
            is_cancelled=False,
            sessions__type=Session.Type.RACE,
            sessions__results__isnull=False,
            driver_standings__isnull=False,
        )
        .distinct()
        .select_related("report")
        .order_by("-start_date")
    )
    result = []
    for event in events:
        report = getattr(event, "report", None)
        synced = last_sync(event)
        if force or report is None or (synced and synced > report.generated_at):
            result.append(event)
    return result


@shared_task
def build_race_reports():
    if not cache.add(LOCK, True, LOCK_TIMEOUT):
        return "race reports: already running"
    try:
        return run_build()
    finally:
        cache.delete(LOCK)


def run_build():
    events = events_to_report()
    if not events:
        return "race reports: nothing to build"
    service = ReportService()
    lines = []
    for event in events[:MAX_REPORTS]:
        try:
            report = service.generate(event)
        except Exception as exc:
            logger.exception("Race report for %s failed", event)
            service.fail(event, exc)
            lines.append(f"{event.season} r{event.round} failed")
            continue
        lines.append(f"{event.season} r{event.round} {report.size // 1024} KB")
    if len(events) > MAX_REPORTS:
        lines.append(f"{len(events) - MAX_REPORTS} more next time")
    return "race reports: " + "; ".join(lines)
