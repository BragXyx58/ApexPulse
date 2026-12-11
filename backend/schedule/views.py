import uuid

from django.db.models import F, Prefetch, Q
from django.http import Http404, HttpResponse
from django.urls import reverse
from rest_framework import viewsets
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle

from accounts.models import User
from accounts.services import FavoritesService
from f1.models import Constructor, Driver
from f1.serializers import ConstructorSerializer, DriverSerializer

from .ics import IcsFeedService
from .models import Event, Series, Session
from .serializers import (
    CalendarQuerySerializer,
    EventDetailSerializer,
    EventSerializer,
    SearchResultSerializer,
    SeriesSerializer,
)

SEARCH_LIMIT = 20


class IcsFeedThrottle(SimpleRateThrottle):
    scope = "ics"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": view.kwargs.get("token")}


class CalendarViewSet(viewsets.ViewSet):
    def get_permissions(self):
        if self.action in {"ics_link", "regenerate_ics"}:
            return [IsAuthenticated()]
        return [AllowAny()]

    def get_throttles(self):
        if self.action == "ics_feed":
            return [IcsFeedThrottle()]
        return super().get_throttles()

    def series(self, request):
        return Response(SeriesSerializer(Series.objects.filter(is_active=True), many=True).data)

    def list(self, request):
        query = CalendarQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        params = query.validated_data

        events = self._events().filter(start_date__lte=params["date_to"], end_date__gte=params["date_from"])
        codes = params.get("series")
        if codes:
            events = events.filter(series__code__in=codes)
        elif request.user.is_authenticated:
            followed = FavoritesService().followed_series(request.user)
            if followed:
                events = events.filter(series_id__in=[favorite.series_id for favorite in followed])
        return Response(EventSerializer(events, many=True).data)

    def retrieve(self, request, event_id):
        event = self._events().filter(pk=event_id).first()
        if event is None:
            raise Http404
        return Response(EventDetailSerializer(event).data)

    def search(self, request):
        q = request.query_params.get("q", "").strip()
        if len(q) < 2:
            return Response({"events": [], "drivers": [], "constructors": []})
        events = (
            Event.objects.filter(series__is_active=True)
            .filter(
                Q(name__icontains=q)
                | Q(circuit__name__icontains=q)
                | Q(circuit__locality__icontains=q)
                | Q(circuit__country__icontains=q)
            )
            .select_related("series", "circuit")
            .order_by("-start_date", "id")[:SEARCH_LIMIT]
        )
        drivers, constructors = [], []
        if request.user.is_authenticated:
            drivers = Driver.objects.filter(
                Q(first_name__icontains=q) | Q(last_name__icontains=q) | Q(code__iexact=q)
            ).exclude(jolpica_id__startswith="openf1-")[:SEARCH_LIMIT]
            constructors = Constructor.objects.filter(name__icontains=q)[:SEARCH_LIMIT]
        return Response(
            {
                "events": SearchResultSerializer(events, many=True).data,
                "drivers": DriverSerializer(drivers, many=True).data,
                "constructors": ConstructorSerializer(constructors, many=True).data,
            }
        )

    def ics_link(self, request):
        return Response({"url": self._ics_url(request, request.user)})

    def regenerate_ics(self, request):
        request.user.ics_token = uuid.uuid4()
        request.user.save(update_fields=["ics_token"])
        return Response({"url": self._ics_url(request, request.user)})

    def ics_feed(self, request, token):
        user = User.objects.filter(ics_token=token, is_active=True).first()
        if user is None:
            raise Http404
        response = HttpResponse(IcsFeedService().build_feed(user), content_type="text/calendar; charset=utf-8")
        response["Content-Disposition"] = 'inline; filename="apexpulse.ics"'
        return response

    @staticmethod
    def _events():
        return (
            Event.objects.filter(series__is_active=True)
            .select_related("series", "circuit")
            .prefetch_related(Prefetch("sessions", queryset=Session.objects.order_by(F("start_time").asc(nulls_last=True), "id")))
            .order_by("start_date", "id")
        )

    @staticmethod
    def _ics_url(request, user):
        return request.build_absolute_uri(reverse("ics_feed", args=[user.ics_token]))
