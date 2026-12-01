from celery import shared_task
from django.utils import timezone

from .models import Series
from .services import ScheduleSyncService


def seasons_to_sync(today):
    if today.month >= 11:
        return [today.year, today.year + 1]
    return [today.year]


@shared_task
def sync_schedule(series_code, season=None):
    series = Series.objects.filter(code=series_code, is_active=True).first()
    if series is None:
        return f"{series_code}: skipped"

    results = []
    for year in [season] if season else seasons_to_sync(timezone.now()):
        run = ScheduleSyncService().sync(series, year)
        results.append(f"{year} {run.status}, created {run.created_count}, updated {run.updated_count}")
    return f"{series_code}: " + "; ".join(results)
