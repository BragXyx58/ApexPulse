from django.db.models import Count, Max, Sum
from django.http import Http404
from django.utils import timezone
from rest_framework import serializers, viewsets
from rest_framework.response import Response

from analytics.models import AnalyticsResult
from schedule.models import Event, Session

from .models import Constructor, ConstructorStanding, Driver, DriverStanding, Lap, SessionInterruption, SessionResult
from .serializers import (
    ConstructorDetailSerializer,
    ConstructorSerializer,
    DriverDetailSerializer,
    DriverSerializer,
    EventBriefSerializer,
    EventHeaderSerializer,
    SessionBriefSerializer,
)
from .telemetry import telemetry_state

RESULT_ORDER = [
    Session.Type.RACE,
    Session.Type.SPRINT,
    Session.Type.QUALIFYING,
    Session.Type.SPRINT_QUALI,
    Session.Type.FP3,
    Session.Type.FP2,
    Session.Type.FP1,
]
RACES = [Session.Type.RACE, Session.Type.SPRINT]
MAX_POINTS = {
    "drivers": {Session.Type.RACE: 25, Session.Type.SPRINT: 8},
    "constructors": {Session.Type.RACE: 25 + 18, Session.Type.SPRINT: 8 + 7},
}


class F1DataView(viewsets.ViewSet):
    def results(self, request, event_id):
        event = self._event(event_id)
        sessions = self._sorted(event.sessions.annotate(rows=Count("results")).filter(rows__gt=0))
        session = self._pick(request, sessions)
        rows = []
        if session is not None:
            results = list(session.results.select_related("driver", "constructor"))
            favourites = self._favourite_drivers(request.user)
            fastest = None
            if session.type in RACES:
                fastest = min((r.fastest_lap_ms for r in results if r.fastest_lap_ms), default=None)
            rows = [
                {
                    "position": result.position,
                    "position_text": result.position_text,
                    "driver": DriverSerializer(result.driver).data,
                    "constructor": ConstructorSerializer(result.constructor).data,
                    "grid": result.grid,
                    "laps": result.laps,
                    "points": result.points,
                    "status": result.status,
                    "time": result.race_time,
                    "best_lap_ms": result.fastest_lap_ms,
                    "fastest_lap": fastest is not None and result.fastest_lap_ms == fastest,
                    "favourite": result.driver_id in favourites,
                }
                for result in results
            ]
        previous, following = self._neighbours(event)
        return Response(
            {
                "event": EventHeaderSerializer(event).data,
                "previous": EventHeaderSerializer(previous).data if previous else None,
                "next": EventHeaderSerializer(following).data if following else None,
                "sessions": SessionBriefSerializer(sessions, many=True).data,
                "session": SessionBriefSerializer(session).data if session else None,
                "telemetry": telemetry_state(session) if session and session.type in RACES else None,
                "results": rows,
            }
        )

    def race_control(self, request, event_id):
        event = self._event(event_id)
        stored = {
            result.session_id: result
            for result in AnalyticsResult.objects.filter(session__event=event, kind=AnalyticsResult.Kind.RACE_CONTROL)
        }
        sessions = self._sorted(event.sessions.filter(pk__in=stored))
        session = self._pick(request, sessions)
        messages, interruptions = [], []
        if session is not None:
            messages = stored[session.pk].data.get("messages", [])
            interruptions = [
                {"kind": i.kind, "lap": i.lap, "started_at": i.started_at, "ended_at": i.ended_at}
                for i in SessionInterruption.objects.filter(session=session)
            ]
        return Response(
            {
                "event": EventBriefSerializer(event).data,
                "sessions": SessionBriefSerializer(sessions, many=True).data,
                "session": SessionBriefSerializer(session).data if session else None,
                "messages": messages,
                "interruptions": interruptions,
            }
        )

    def standings(self, request, kind):
        if kind not in MAX_POINTS:
            raise Http404
        season = self._season(request)
        model = DriverStanding if kind == "drivers" else ConstructorStanding
        event = (
            Event.objects.filter(series__code="f1", season=season, **{f"{self._related(model)}__isnull": False})
            .distinct()
            .order_by("-round")
            .first()
        )
        rounds = Event.objects.filter(series__code="f1", season=season, is_cancelled=False).count()
        if event is None:
            return Response({"season": season, "rounds": rounds, "event": None, "champion": None, "standings": []})

        if kind == "drivers":
            standings = DriverStanding.objects.filter(event=event).select_related("driver")
            teams = self._teams(season)
            favourites = self._favourite_drivers(request.user)
            rows = [
                {
                    "position": s.position,
                    "driver": DriverSerializer(s.driver).data,
                    "constructor": ConstructorSerializer(teams[s.driver_id]).data if s.driver_id in teams else None,
                    "points": s.points,
                    "wins": s.wins,
                    "favourite": s.driver_id in favourites,
                }
                for s in standings
            ]
        else:
            standings = ConstructorStanding.objects.filter(event=event).select_related("constructor")
            favourites = self._favourite_constructors(request.user)
            rows = [
                {
                    "position": s.position,
                    "constructor": ConstructorSerializer(s.constructor).data,
                    "points": s.points,
                    "wins": s.wins,
                    "favourite": s.constructor_id in favourites,
                }
                for s in standings
            ]
        return Response(
            {
                "season": season,
                "rounds": rounds,
                "event": EventHeaderSerializer(event).data,
                "champion": self._champion(kind, event, rows),
                "standings": rows,
            }
        )

    def seasons(self, request):
        seasons = set(
            SessionResult.objects.filter(session__event__series__code="f1").values_list(
                "session__event__season", flat=True
            )
        )
        year = timezone.now().year
        if Event.objects.filter(series__code="f1", season=year).exists():
            seasons.add(year)
        return Response({"seasons": sorted(seasons, reverse=True)})

    def season_events(self, request, season):
        events = list(
            Event.objects.filter(series__code="f1", season=season)
            .select_related("circuit")
            .prefetch_related("sessions")
            .order_by("round")
        )
        if not events:
            raise Http404
        tops = {}
        results = SessionResult.objects.filter(
            session__event__in=events,
            session__type__in=[Session.Type.RACE, Session.Type.QUALIFYING],
            position__lte=3,
        ).select_related("session", "driver", "constructor")
        for result in results.order_by("position"):
            tops.setdefault((result.session.event_id, result.session.type), []).append(
                {
                    "driver": DriverSerializer(result.driver).data,
                    "constructor": ConstructorSerializer(result.constructor).data,
                }
            )
        with_laps = set(
            Lap.objects.filter(session__event__in=events, session__type=Session.Type.RACE)
            .order_by()
            .values_list("session__event_id", flat=True)
            .distinct()
        )
        rows = []
        upcoming = False
        for event in events:
            sessions = {session.type: session for session in event.sessions.all()}
            podium = tops.get((event.pk, Session.Type.RACE), [])
            if event.is_cancelled:
                status = "cancelled"
            elif podium:
                status = "finished"
            else:
                status = "upcoming" if upcoming else "next"
                upcoming = True
            race = sessions.get(Session.Type.RACE)
            pole = tops.get((event.pk, Session.Type.QUALIFYING), [])
            rows.append(
                {
                    **EventHeaderSerializer(event).data,
                    "status": status,
                    "sprint": Session.Type.SPRINT in sessions,
                    "race_start": race.start_time if race else None,
                    "podium": podium,
                    "pole": pole[0] if pole else None,
                    "telemetry": event.pk in with_laps,
                }
            )
        return Response({"season": season, "events": rows})

    def drivers(self, request):
        season = self._season(request)
        drivers = Driver.objects.filter(
            results__session__event__season=season,
            results__session__event__series__code="f1",
            results__session__type__in=[Session.Type.RACE, Session.Type.QUALIFYING],
        ).distinct()
        teams = self._teams(season)
        standings = self._last_standings(DriverStanding, season, "driver_id")
        favourites = self._favourite_drivers(request.user)
        rows = [
            {
                "driver": DriverSerializer(driver).data,
                "constructor": ConstructorSerializer(teams[driver.pk]).data if driver.pk in teams else None,
                "position": standings[driver.pk].position if driver.pk in standings else None,
                "points": standings[driver.pk].points if driver.pk in standings else 0,
                "favourite": driver.pk in favourites,
            }
            for driver in drivers
        ]
        rows.sort(key=lambda row: (row["position"] is None, row["position"] or 0, row["driver"]["last_name"]))
        return Response({"season": season, "drivers": rows})

    def driver(self, request, driver_id):
        driver = Driver.objects.filter(jolpica_id=driver_id).first()
        if driver is None:
            raise Http404
        season = self._season(request)
        results = list(
            SessionResult.objects.filter(
                driver=driver, session__event__season=season, session__event__series__code="f1"
            ).select_related("session__event", "constructor")
        )
        races = sorted((r for r in results if r.session.type in RACES), key=lambda r: r.session.start_time)
        standing = self._last_standings(DriverStanding, season, "driver_id").get(driver.pk)
        positions = [r.position for r in races if r.session.type == Session.Type.RACE and r.position]
        team = max(results, key=lambda r: r.session.start_time).constructor if results else None
        return Response(
            {
                "season": season,
                "driver": DriverDetailSerializer(driver).data,
                "constructor": ConstructorSerializer(team).data if team else None,
                "favourite": driver.pk in self._favourite_drivers(request.user),
                "stats": {
                    "position": standing.position if standing else None,
                    "points": standing.points if standing else 0,
                    "wins": standing.wins if standing else 0,
                    "podiums": sum(1 for p in positions if p <= 3),
                    "poles": sum(1 for r in results if r.session.type == Session.Type.QUALIFYING and r.position == 1),
                    "best_finish": min(positions, default=None),
                    "races": sum(1 for r in races if r.session.type == Session.Type.RACE),
                    "dnfs": sum(1 for r in races if r.session.type == Session.Type.RACE and r.position is None),
                },
                "results": [
                    {
                        "event": EventBriefSerializer(r.session.event).data,
                        "session_type": r.session.type,
                        "grid": r.grid,
                        "position": r.position,
                        "position_text": r.position_text,
                        "points": r.points,
                        "status": r.status,
                    }
                    for r in races
                ],
            }
        )

    def constructors(self, request):
        season = self._season(request)
        constructors = Constructor.objects.filter(
            results__session__event__season=season, results__session__event__series__code="f1"
        ).distinct()
        standings = self._last_standings(ConstructorStanding, season, "constructor_id")
        drivers = self._team_drivers(season)
        favourites = self._favourite_constructors(request.user)
        rows = [
            {
                "constructor": ConstructorSerializer(team).data,
                "position": standings[team.pk].position if team.pk in standings else None,
                "points": standings[team.pk].points if team.pk in standings else 0,
                "drivers": DriverSerializer(drivers.get(team.pk, []), many=True).data,
                "favourite": team.pk in favourites,
            }
            for team in constructors
        ]
        rows.sort(key=lambda row: (row["position"] is None, row["position"] or 0, row["constructor"]["name"]))
        return Response({"season": season, "constructors": rows})

    def constructor(self, request, team_id):
        team = Constructor.objects.filter(jolpica_id=team_id).first()
        if team is None:
            raise Http404
        season = self._season(request)
        results = SessionResult.objects.filter(
            constructor=team, session__event__season=season, session__event__series__code="f1"
        ).select_related("session__event", "driver")
        races = [r for r in results if r.session.type in RACES]
        standing = self._last_standings(ConstructorStanding, season, "constructor_id").get(team.pk)
        drivers = {}
        for r in races:
            row = drivers.setdefault(r.driver_id, {"driver": DriverSerializer(r.driver).data, "points": 0})
            row["points"] += r.points
        events = {}
        for r in sorted(races, key=lambda r: r.session.start_time):
            row = events.setdefault(
                r.session.event_id,
                {"event": EventBriefSerializer(r.session.event).data, "points": 0, "best_position": None},
            )
            row["points"] += r.points
            if r.session.type == Session.Type.RACE and r.position:
                row["best_position"] = min(filter(None, [row["best_position"], r.position]))
        race_positions = [r.position for r in races if r.session.type == Session.Type.RACE and r.position]
        return Response(
            {
                "season": season,
                "constructor": ConstructorDetailSerializer(team).data,
                "favourite": team.pk in self._favourite_constructors(request.user),
                "stats": {
                    "position": standing.position if standing else None,
                    "points": standing.points if standing else 0,
                    "wins": standing.wins if standing else 0,
                    "podiums": sum(1 for p in race_positions if p <= 3),
                    "poles": results.filter(session__type=Session.Type.QUALIFYING, position=1).count(),
                },
                "drivers": sorted(drivers.values(), key=lambda row: -row["points"]),
                "results": list(events.values()),
            }
        )

    @staticmethod
    def _neighbours(event):
        events = Event.objects.filter(series__code="f1", season=event.season, is_cancelled=False)
        events = events.select_related("circuit")
        previous = events.filter(round__lt=event.round).order_by("-round").first()
        following = events.filter(round__gt=event.round).order_by("round").first()
        return previous, following

    @staticmethod
    def _event(event_id):
        event = Event.objects.filter(pk=event_id, series__code="f1").first()
        if event is None:
            raise Http404
        return event

    @staticmethod
    def _sorted(sessions):
        order = {session_type: index for index, session_type in enumerate(RESULT_ORDER)}
        return sorted(sessions, key=lambda session: order.get(session.type, len(order)))

    @staticmethod
    def _pick(request, sessions):
        wanted = request.query_params.get("session")
        if not wanted:
            return sessions[0] if sessions else None
        for session in sessions:
            if session.type == wanted.upper() or str(session.pk) == wanted:
                return session
        raise Http404

    @staticmethod
    def _season(request):
        value = request.query_params.get("season")
        if value:
            if not value.isdigit():
                raise serializers.ValidationError({"season": ["Must be a year."]})
            return int(value)
        latest = SessionResult.objects.filter(session__event__series__code="f1").aggregate(
            season=Max("session__event__season")
        )["season"]
        return latest or timezone.now().year

    @staticmethod
    def _teams(season):
        teams = {}
        results = (
            SessionResult.objects.filter(session__event__season=season, session__event__series__code="f1")
            .select_related("constructor")
            .order_by("session__start_time")
        )
        for result in results:
            teams[result.driver_id] = result.constructor
        return teams

    @staticmethod
    def _team_drivers(season):
        teams = {}
        results = (
            SessionResult.objects.filter(
                session__event__season=season,
                session__event__series__code="f1",
                session__type__in=[Session.Type.RACE, Session.Type.QUALIFYING],
            )
            .select_related("driver")
            .order_by("session__start_time")
        )
        for result in results:
            drivers = teams.setdefault(result.constructor_id, [])
            if result.driver not in drivers:
                drivers.append(result.driver)
        return teams

    @staticmethod
    def _related(model):
        return model._meta.get_field("event").remote_field.related_name

    @classmethod
    def _last_standings(cls, model, season, key):
        event = (
            Event.objects.filter(series__code="f1", season=season, **{f"{cls._related(model)}__isnull": False})
            .order_by("-round")
            .first()
        )
        if event is None:
            return {}
        return {getattr(s, key): s for s in model.objects.filter(event=event)}

    @classmethod
    def _champion(cls, kind, event, rows):
        if not rows:
            return None
        races = list(
            Session.objects.filter(
                event__series__code="f1", event__season=event.season, event__is_cancelled=False, type__in=RACES
            ).values_list("event__round", "type")
        )

        def points_left(after):
            return sum(MAX_POINTS[kind][session_type] for number, session_type in races if number > after)

        def rounds_left(after):
            return len({number for number, _ in races if number > after})

        leader = rows[0]
        runner_up = rows[1] if len(rows) > 1 else None
        if leader["points"] - (runner_up["points"] if runner_up else 0) <= points_left(event.round):
            return None
        decided = cls._decided(kind, event, points_left)
        key = "driver" if kind == "drivers" else "constructor"
        return {
            key: leader[key],
            "points": leader["points"],
            "round": event.round,
            "points_left": points_left(event.round),
            "rounds_left": rounds_left(event.round),
            "runner_up": {key: runner_up[key], "points": runner_up["points"]} if runner_up else None,
            "decided": {"event": EventHeaderSerializer(decided).data, "rounds_left": rounds_left(decided.round)},
        }

    @classmethod
    def _decided(cls, kind, event, points_left):
        model = DriverStanding if kind == "drivers" else ConstructorStanding
        tops = {}
        standings = model.objects.filter(
            event__series__code="f1", event__season=event.season, event__round__lte=event.round, position__lte=2
        ).select_related("event__circuit")
        for standing in standings.order_by("event__round", "position"):
            tops.setdefault(standing.event, []).append(standing.points)
        for past, points in tops.items():
            if points[0] - (points[1] if len(points) > 1 else 0) > points_left(past.round):
                return past
        return event

    @staticmethod
    def _favourite_drivers(user):
        return set(user.favorite_drivers.values_list("driver_id", flat=True))

    @staticmethod
    def _favourite_constructors(user):
        return set(user.favorite_constructors.values_list("constructor_id", flat=True))
