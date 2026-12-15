from django.db import transaction
from django.utils import timezone

from analytics.rivalry import RivalryService
from f1.models import DriverStanding, SessionResult
from f1.serializers import ConstructorSerializer, DriverSerializer, EventBriefSerializer
from f1.stats import DriverStatsService, last_standing, latest_season
from reports.models import RaceReport, pdf_url
from schedule.models import Event, Series, Session
from schedule.serializers import SeriesSerializer, SessionSerializer

from .models import DashboardBlock
from .services import FavoritesService

DEFAULT_ORDER = [
    DashboardBlock.Kind.NEXT_SESSION,
    DashboardBlock.Kind.LATEST_REPORT,
    DashboardBlock.Kind.FAV_DRIVERS,
    DashboardBlock.Kind.RIVALRY,
]
PROGRESS_ROUNDS = 8


class DashboardService:
    def layout(self, user):
        saved = list(user.dashboard_blocks.all())
        if not saved:
            return [(kind, True) for kind in DEFAULT_ORDER]
        layout = [(block.kind, block.is_visible) for block in saved]
        known = {kind for kind, _ in layout}
        return layout + [(kind, True) for kind in DEFAULT_ORDER if kind not in known]

    def blocks(self, user, now=None):
        now = now or timezone.now()
        builders = {
            DashboardBlock.Kind.NEXT_SESSION: lambda: self.next_session(user, now),
            DashboardBlock.Kind.LATEST_REPORT: self.latest_report,
            DashboardBlock.Kind.FAV_DRIVERS: lambda: self.favourite_drivers(user),
            DashboardBlock.Kind.RIVALRY: lambda: self.rivalry(user),
        }
        return [
            {"kind": kind, "is_visible": visible, "data": builders[kind]() if visible else None}
            for kind, visible in self.layout(user)
        ]

    @transaction.atomic
    def save_order(self, user, blocks):
        user.dashboard_blocks.all().delete()
        DashboardBlock.objects.bulk_create(
            DashboardBlock(user=user, kind=kind, position=position, is_visible=visible)
            for position, (kind, visible) in enumerate(blocks)
        )

    def next_session(self, user, now):
        series = [favourite.series for favourite in FavoritesService().followed_series(user)]
        if not series:
            series = list(Series.objects.filter(is_active=True))
        session = (
            Session.objects.filter(event__series__in=series, event__is_cancelled=False, start_time__gt=now)
            .select_related("event__series")
            .order_by("start_time")
            .first()
        )
        if session is None:
            return None
        return {
            "series": SeriesSerializer(session.event.series).data,
            "event": EventBriefSerializer(session.event).data,
            "session": SessionSerializer(session).data,
        }

    def latest_report(self):
        event = (
            Event.objects.filter(
                series__code="f1", sessions__type=Session.Type.RACE, sessions__results__isnull=False
            )
            .distinct()
            .order_by("-start_date")
            .first()
        )
        if event is None:
            return None
        ready = RaceReport.objects.filter(event=event, status=RaceReport.Status.READY).exists()
        return {"event": EventBriefSerializer(event).data, "pdf_url": pdf_url(event.pk) if ready else None}

    def favourite_drivers(self, user):
        season = latest_season()
        stats = DriverStatsService()
        rows = []
        for favourite in user.favorite_drivers.select_related("driver").order_by("id"):
            driver = favourite.driver
            last_race = (
                SessionResult.objects.filter(
                    driver=driver,
                    session__type=Session.Type.RACE,
                    session__event__series__code="f1",
                    session__event__season=season,
                )
                .select_related("session__event", "constructor")
                .order_by("-session__event__round")
                .first()
            )
            standing = last_standing(DriverStanding, season, driver=driver)
            rows.append(
                {
                    "driver": DriverSerializer(driver).data,
                    "constructor": ConstructorSerializer(last_race.constructor).data if last_race else None,
                    "position": standing.position if standing else None,
                    "points": standing.points if standing else 0,
                    "last_race": self._race(last_race) if last_race else None,
                    "progress": [
                        {"round": row["round"], "total": row["total"]}
                        for row in stats.points_progress(driver, season)[-PROGRESS_ROUNDS:]
                    ],
                }
            )
        rows.sort(key=lambda row: (row["position"] is None, row["position"] or 0))
        return {"season": season, "drivers": rows}

    @staticmethod
    def _race(result):
        return {
            "event": EventBriefSerializer(result.session.event).data,
            "position": result.position,
            "position_text": result.position_text,
        }

    def rivalry(self, user):
        favourites = [favourite.driver for favourite in user.favorite_drivers.select_related("driver").order_by("id")]
        if not favourites:
            return None
        season = latest_season()
        service = RivalryService()
        rival = favourites[1] if len(favourites) > 1 else service.teammate_of(favourites[0], season)
        if rival is None:
            return None
        comparison = service.compare_drivers(favourites[0], rival, season)
        comparison.pop("by_round")
        return comparison
