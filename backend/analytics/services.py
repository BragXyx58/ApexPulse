import hashlib
import json
from datetime import timedelta

from django.db.models import Max

from f1.models import Lap, PitStop, SessionInterruption, SessionResult, Stint
from f1.serializers import ConstructorSerializer, DriverSerializer
from schedule.clients import OpenF1Client
from schedule.providers import parse_utc

from .models import AnalyticsResult

WEATHER_POINTS = 60
PARKED_SECONDS = 120


def params_hash(params):
    return hashlib.sha1(json.dumps(params, sort_keys=True).encode()).hexdigest()


class AnalyticsService:
    def __init__(self, openf1=None):
        self.openf1 = openf1 or OpenF1Client()

    def compute(self, session, kind, params):
        if kind == AnalyticsResult.Kind.PACE:
            drivers = self._drivers(session, params["drivers"])
            return self._cached(session, kind, params, lambda: self.race_pace(session, drivers))
        if kind == AnalyticsResult.Kind.TELEMETRY:
            drivers = self._drivers(session, params["drivers"])
            return self._cached(session, kind, params, lambda: self.lap_telemetry(session, drivers, params["lap"]))
        if kind == AnalyticsResult.Kind.WEATHER:
            return self._cached(session, kind, params, lambda: self.weather(session))
        raise ValueError(f"Unknown analytics kind: {kind}")

    def race_pace(self, session, drivers):
        total = Lap.objects.filter(session=session).aggregate(total=Max("lap_number"))["total"] or 0
        teams = self._teams(session)
        pit_laps = {}
        for driver_id, lap in PitStop.objects.filter(
            session=session, driver__in=drivers, kind=PitStop.Kind.REGULAR
        ).values_list("driver_id", "lap"):
            pit_laps.setdefault(driver_id, set()).add(lap)
        series = []
        for driver in drivers:
            times = [None] * total
            marked = set(pit_laps.get(driver.pk, set()))
            for lap in Lap.objects.filter(session=session, driver=driver):
                times[lap.lap_number - 1] = lap.lap_time_ms
                if lap.is_pit_out_lap:
                    marked.add(lap.lap_number)
            team = teams.get(driver.pk)
            series.append(
                {
                    "driver": DriverSerializer(driver).data,
                    "constructor": ConstructorSerializer(team).data if team else None,
                    "times": times,
                    "pit_laps": sorted(marked),
                }
            )
        return {"laps": list(range(1, total + 1)), "drivers": series, "zones": self._zones(session, total)}

    def lap_telemetry(self, session, drivers, lap_number):
        rows = self.openf1.drivers(session.openf1_session_key)
        numbers = {row.get("name_acronym"): row["driver_number"] for row in rows}
        teams = self._teams(session)
        series = []
        for driver in drivers:
            lap = Lap.objects.filter(session=session, driver=driver, lap_number=lap_number).first()
            points = []
            if lap and lap.started_at and lap.lap_time_ms and driver.code in numbers:
                end = lap.started_at + timedelta(milliseconds=lap.lap_time_ms)
                rows = self.openf1.car_data(session.openf1_session_key, numbers[driver.code], lap.started_at, end)
                for row in sorted(rows, key=lambda row: row["date"]):
                    moment = parse_utc(row["date"])
                    points.append(
                        {
                            "t": round((moment - lap.started_at).total_seconds(), 3),
                            "speed": row.get("speed"),
                            "throttle": row.get("throttle"),
                            "brake": row.get("brake"),
                            "gear": row.get("n_gear"),
                        }
                    )
            team = teams.get(driver.pk)
            series.append(
                {
                    "driver": DriverSerializer(driver).data,
                    "constructor": ConstructorSerializer(team).data if team else None,
                    "lap_time_ms": lap.lap_time_ms if lap else None,
                    "points": points,
                }
            )
        return {"lap": lap_number, "drivers": series}

    def weather(self, session):
        rows = [
            row
            for row in self.openf1.weather(session.openf1_session_key)
            if row.get("air_temperature") and row.get("track_temperature")
        ]
        rows.sort(key=lambda row: row["date"])
        if not rows:
            return {"air": None, "track": None, "humidity": None, "rain": False, "points": []}
        step = max(1, len(rows) // WEATHER_POINTS)
        air = [row["air_temperature"] for row in rows]
        track = [row["track_temperature"] for row in rows]
        return {
            "air": {"min": min(air), "max": max(air)},
            "track": {"min": min(track), "max": max(track)},
            "humidity": round(sum(row["humidity"] for row in rows) / len(rows), 1),
            "rain": any(row.get("rainfall") for row in rows),
            "points": [
                {
                    "date": row["date"],
                    "air": row["air_temperature"],
                    "track": row["track_temperature"],
                    "rain": bool(row.get("rainfall")),
                }
                for row in rows[::step]
            ],
        }

    def strategy(self, session):
        stints = {}
        for stint in Stint.objects.filter(session=session).order_by("stint_number"):
            stints.setdefault(stint.driver_id, []).append(stint)
        stops = {}
        for stop in PitStop.objects.filter(session=session).order_by("lap", "pit_out_at"):
            stops.setdefault(stop.driver_id, []).append(stop)
        rows = []
        for result in self._results(session):
            driver_stints = merge_stints(stints.get(result.driver_id, []))
            new_stints = {stint["lap_start"] for stint in driver_stints[1:]}
            driver_stops = stops.get(result.driver_id, [])
            rows.append(
                {
                    "driver": DriverSerializer(result.driver).data,
                    "constructor": ConstructorSerializer(result.constructor).data,
                    "position": result.position,
                    "stints": driver_stints,
                    "pit_stops": [
                        {"lap": stop.lap, "duration_s": stop.duration_s, "tyre_change": stop.lap + 1 in new_stints}
                        for stop in driver_stops
                        if stop.kind == PitStop.Kind.REGULAR
                    ],
                    "red_flag_stops": [
                        {
                            "lap": stop.lap,
                            "duration_s": stop.duration_s,
                            "parked": stop.duration_s is not None and stop.duration_s > PARKED_SECONDS,
                            "tyre_change": stop.lap + 1 in new_stints,
                        }
                        for stop in driver_stops
                        if stop.kind == PitStop.Kind.RED_FLAG
                    ],
                }
            )
        return {"drivers": rows}

    def overview(self, session, weather):
        results = self._results(session)
        stops = PitStop.objects.filter(session=session)
        interruptions = list(SessionInterruption.objects.filter(session=session).values_list("kind", flat=True))
        fastest = min((r for r in results if r.fastest_lap_ms), key=lambda r: r.fastest_lap_ms, default=None)
        fastest_lap = None
        if fastest:
            laps = Lap.objects.filter(session=session, driver=fastest.driver, lap_time_ms=fastest.fastest_lap_ms)
            fastest_lap = laps.values_list("lap_number", flat=True).first()
        winner = next((r for r in results if r.position == 1), None)
        total = Lap.objects.filter(session=session).aggregate(total=Max("lap_number"))["total"]
        return {
            "start_finish": [
                {
                    "driver": DriverSerializer(r.driver).data,
                    "constructor": ConstructorSerializer(r.constructor).data,
                    "grid": r.grid,
                    "position": r.position,
                    "position_text": r.position_text,
                    "gained": r.grid - r.position if r.grid and r.position else None,
                }
                for r in results
            ],
            "numbers": {
                "laps": total or (winner.laps if winner else None),
                "winner": DriverSerializer(winner.driver).data if winner else None,
                "fastest_lap": (
                    {"driver": DriverSerializer(fastest.driver).data, "ms": fastest.fastest_lap_ms, "lap": fastest_lap}
                    if fastest
                    else None
                ),
                "pit_stops": stops.filter(kind=PitStop.Kind.REGULAR).count(),
                "safety_cars": interruptions.count(SessionInterruption.Kind.SAFETY_CAR),
                "virtual_safety_cars": interruptions.count(SessionInterruption.Kind.VSC),
                "red_flags": interruptions.count(SessionInterruption.Kind.RED_FLAG),
                "retirements": sum(1 for r in results if r.position is None),
            },
            "weather": weather,
        }

    def _cached(self, session, kind, params, compute):
        key = params_hash(params)
        result = AnalyticsResult.objects.filter(session=session, kind=kind, params_hash=key).first()
        if result is None:
            data = compute()
            result, _ = AnalyticsResult.objects.get_or_create(
                session=session, kind=kind, params_hash=key, defaults={"params": params, "data": data}
            )
        return result

    @staticmethod
    def _drivers(session, ids):
        results = SessionResult.objects.filter(session=session, driver__jolpica_id__in=ids).select_related("driver")
        found = {result.driver.jolpica_id: result.driver for result in results}
        return [found[driver_id] for driver_id in ids if driver_id in found]

    @staticmethod
    def _results(session):
        return list(SessionResult.objects.filter(session=session).select_related("driver", "constructor"))

    @staticmethod
    def _teams(session):
        results = SessionResult.objects.filter(session=session).select_related("constructor")
        return {result.driver_id: result.constructor for result in results}

    @staticmethod
    def _zones(session, total):
        starts = list(
            Lap.objects.filter(session=session, started_at__isnull=False).values_list("lap_number", "started_at")
        )
        zones = []
        for interruption in SessionInterruption.objects.filter(session=session):
            to_lap = total
            if interruption.ended_at:
                to_lap = max((n for n, at in starts if at <= interruption.ended_at), default=interruption.lap or total)
            zones.append(
                {
                    "kind": interruption.kind,
                    "from_lap": interruption.lap,
                    "to_lap": to_lap,
                    "started_at": interruption.started_at.isoformat(),
                    "ended_at": interruption.ended_at.isoformat() if interruption.ended_at else None,
                }
            )
        return zones


def merge_stints(stints):
    merged = []
    for stint in stints:
        last = merged[-1] if merged else None
        if last and same_tyre(last, stint):
            last["lap_end"] = stint.lap_end
            continue
        merged.append(
            {
                "number": len(merged) + 1,
                "compound": stint.compound,
                "lap_start": stint.lap_start,
                "lap_end": stint.lap_end,
                "tyre_age_at_start": stint.tyre_age_at_start,
            }
        )
    return merged


def same_tyre(last, stint):
    if None in (last["lap_end"], last["tyre_age_at_start"], stint.tyre_age_at_start):
        return False
    laps = last["lap_end"] - last["lap_start"] + 1
    return (
        stint.compound == last["compound"]
        and stint.lap_start == last["lap_end"] + 1
        and stint.tyre_age_at_start == last["tyre_age_at_start"] + laps
    )
