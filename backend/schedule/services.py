from datetime import time, timezone

import requests
from django.db import transaction
from django.utils import timezone as dj_timezone

from .models import Circuit, Event, Session, SyncRun
from .providers import get_provider, parse_utc


class ScheduleSyncService:
    def __init__(self, provider_factory=get_provider):
        self.provider_factory = provider_factory

    def sync(self, series, season):
        run = SyncRun(
            source=series.source,
            task=f"sync_schedule {series.code} {season}",
            started_at=dj_timezone.now(),
        )
        provider = self.provider_factory(series)
        try:
            events = provider.fetch_events(series, season)
        except requests.RequestException as exc:
            response = getattr(exc, "response", None)
            run.http_status = response.status_code if response is not None else None
            run.status = SyncRun.Status.ERROR
            run.message = str(exc)[:1000]
            return self._finish(run, provider)

        for dto in events:
            created, updated = self._upsert_event(series, dto, full=not provider.errors)
            run.created_count += created
            run.updated_count += updated

        if events and not provider.errors:
            run.updated_count += self._cancel_missing(series, season, [dto.external_id for dto in events])

        logo = next((dto.logo_url for dto in events if dto.logo_url), "")
        if logo and not series.logo_url:
            series.logo_url = logo
            series.save(update_fields=["logo_url"])

        run.status = SyncRun.Status.PARTIAL if provider.errors else SyncRun.Status.OK
        run.message = "\n".join(provider.errors)[:1000]
        return self._finish(run, provider)

    def _finish(self, run, provider):
        client = getattr(provider, "client", None)
        http = getattr(client, "http", None)
        if http is not None:
            if run.http_status is None:
                run.http_status = http.last_status
            if http.rate_limited:
                run.message = "\n".join(filter(None, [run.message, f"429 Too Many Requests: {http.rate_limited}"]))
                http.rate_limited = 0
        run.finished_at = dj_timezone.now()
        run.save()
        return run

    @transaction.atomic
    def _upsert_event(self, series, dto, full=True):
        created = updated = 0
        values = {
            "season": dto.season,
            "round": dto.round,
            "name": dto.name,
            "start_date": dto.start_date,
            "end_date": dto.end_date,
            "circuit": self._circuit(dto.circuit),
            "is_cancelled": False,
        }
        event = Event.objects.filter(series=series, external_id=dto.external_id).first()
        if event is None:
            event = Event.objects.create(series=series, external_id=dto.external_id, **values)
            created += 1
        elif self._apply(event, values):
            event.save()
            updated += 1

        seen = []
        for session_dto in dto.sessions:
            seen.append(session_dto.external_id)
            values = {
                "type": session_dto.type,
                "name": session_dto.name,
                "start_time": self._normalize_time(session_dto.start_time),
            }
            session = event.sessions.filter(external_id=session_dto.external_id).first()
            if session is not None and session.openf1_session_key:
                del values["start_time"]
            if session is None:
                Session.objects.create(event=event, external_id=session_dto.external_id, **values)
                created += 1
            elif self._apply(session, values):
                session.save()
                updated += 1

        if full:
            removed, _ = event.sessions.exclude(external_id="").exclude(external_id__in=seen).delete()
            updated += removed
        return created, updated

    def _cancel_missing(self, series, season, external_ids):
        return (
            Event.objects.filter(series=series, season=season, is_cancelled=False)
            .exclude(external_id="")
            .exclude(external_id__in=external_ids)
            .update(is_cancelled=True)
        )

    def _circuit(self, dto):
        if dto is None:
            return None
        if dto.jolpica_id:
            lookup = {"jolpica_id": dto.jolpica_id}
        elif dto.tsdb_venue_id:
            lookup = {"tsdb_venue_id": dto.tsdb_venue_id}
        else:
            lookup = {"name": dto.name}
        circuit, created = Circuit.objects.get_or_create(
            **lookup,
            defaults={
                "name": dto.name,
                "locality": dto.locality,
                "country": dto.country,
                "latitude": dto.latitude,
                "longitude": dto.longitude,
                "tsdb_venue_id": dto.tsdb_venue_id,
            },
        )
        if not created and dto.country and circuit.country != dto.country:
            circuit.country = dto.country
            circuit.save(update_fields=["country"])
        return circuit

    @staticmethod
    def _normalize_time(raw):
        value = parse_utc(raw) if isinstance(raw, str) else raw
        if value is None:
            return None
        value = value.astimezone(timezone.utc)
        if value.time() == time(0, 0):
            return None
        return value

    @staticmethod
    def _apply(obj, values):
        changed = False
        for name, value in values.items():
            if getattr(obj, name) != value:
                setattr(obj, name, value)
                changed = True
        return changed
