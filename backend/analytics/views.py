from django.core.cache import cache
from django.http import Http404
from rest_framework import serializers, status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from accounts.permissions import IsPremium
from config.exceptions import AnalyticsUnavailable, TelemetryMissing
from f1.models import Lap, SessionResult
from f1.serializers import SessionBriefSerializer
from f1.telemetry import telemetry_state
from schedule.models import Session

from .models import AnalyticsResult
from .services import AnalyticsService, params_hash
from .tasks import PENDING_TIMEOUT, compute_analytics, state_key


class F1AnalyticsView(viewsets.ViewSet):
    permission_classes = [IsAuthenticated, IsPremium]

    def pace(self, request, session_id):
        session = self._session(session_id)
        drivers = self._driver_ids(request, session, limit=3)
        return self._result(session, AnalyticsResult.Kind.PACE, {"drivers": drivers})

    def telemetry(self, request, session_id):
        session = self._session(session_id)
        drivers = self._driver_ids(request, session, limit=2, default=1)
        lap = request.query_params.get("lap")
        if lap is None:
            fastest = (
                Lap.objects.filter(session=session, driver__jolpica_id=drivers[0], lap_time_ms__isnull=False)
                .exclude(is_pit_out_lap=True)
                .order_by("lap_time_ms")
                .first()
            )
            if fastest is None:
                raise Http404
            lap = fastest.lap_number
        elif not lap.isdigit():
            raise serializers.ValidationError({"lap": ["Must be a lap number."]})
        return self._result(session, AnalyticsResult.Kind.TELEMETRY, {"drivers": drivers, "lap": int(lap)})

    def strategy(self, request, session_id):
        session = self._session(session_id)
        return Response({"session": SessionBriefSerializer(session).data, **AnalyticsService().strategy(session)})

    def overview(self, request, session_id):
        session = self._session(session_id)
        weather = self._stored(session, AnalyticsResult.Kind.WEATHER, {})
        if weather is None:
            return self._pending(session, AnalyticsResult.Kind.WEATHER, {})
        overview = AnalyticsService().overview(session, weather.data)
        return Response({"status": "ready", "session": SessionBriefSerializer(session).data, **overview})

    def _result(self, session, kind, params):
        result = self._stored(session, kind, params)
        if result is None:
            return self._pending(session, kind, params)
        return Response(
            {"status": "ready", "session": SessionBriefSerializer(session).data, "params": params, "data": result.data}
        )

    @staticmethod
    def _stored(session, kind, params):
        return AnalyticsResult.objects.filter(session=session, kind=kind, params_hash=params_hash(params)).first()

    @staticmethod
    def _pending(session, kind, params):
        key = state_key(session.pk, kind, params)
        state = cache.get(key)
        if state == "failed":
            raise AnalyticsUnavailable()
        if state is None:
            cache.set(key, "pending", PENDING_TIMEOUT)
            compute_analytics.delay(session.pk, kind, params)
        return Response({"status": "pending"}, status=status.HTTP_202_ACCEPTED)

    @staticmethod
    def _session(session_id):
        session = Session.objects.filter(
            pk=session_id,
            event__series__code="f1",
            type__in=[Session.Type.RACE, Session.Type.SPRINT],
            openf1_session_key__isnull=False,
        ).first()
        if session is None:
            raise Http404
        if telemetry_state(session) == "missing":
            raise TelemetryMissing()
        return session

    @staticmethod
    def _driver_ids(request, session, limit, default=None):
        results = SessionResult.objects.filter(session=session).select_related("driver")
        known = {result.driver.jolpica_id for result in results}
        value = request.query_params.get("drivers", "")
        ids = [driver_id.strip() for driver_id in value.split(",") if driver_id.strip()]
        if not ids:
            ids = [result.driver.jolpica_id for result in results if result.position][: default or limit]
        unknown = [driver_id for driver_id in ids if driver_id not in known]
        if unknown:
            raise serializers.ValidationError({"drivers": [f"Not in this session: {', '.join(unknown)}."]})
        if len(ids) > limit:
            raise serializers.ValidationError({"drivers": [f"Up to {limit} drivers."]})
        if not ids:
            raise Http404
        return ids
