import requests
from celery import shared_task
from django.core.cache import cache

from schedule.models import Session

from .services import AnalyticsService, params_hash

PENDING_TIMEOUT = 5 * 60
FAILED_TIMEOUT = 60


def state_key(session_id, kind, params):
    return f"analytics:{session_id}:{kind}:{params_hash(params)}"


@shared_task
def compute_analytics(session_id, kind, params):
    key = state_key(session_id, kind, params)
    session = Session.objects.filter(pk=session_id).first()
    if session is None:
        cache.delete(key)
        return f"{kind}: session {session_id} not found"
    try:
        AnalyticsService().compute(session, kind, params)
    except requests.RequestException as exc:
        cache.set(key, "failed", FAILED_TIMEOUT)
        return f"{kind}: {exc}"
    cache.delete(key)
    return f"{kind}: ready"
