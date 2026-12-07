import hashlib
import re
from datetime import timedelta
from decimal import Decimal
from operator import attrgetter

import requests
from django.db import transaction
from django.utils import timezone

from analytics.models import AnalyticsResult
from schedule.clients import OpenF1Client
from schedule.models import SyncRun
from schedule.providers import parse_utc

from .models import Driver, Lap, PitStop, SessionInterruption, Stint

RED_FLAG = re.compile(r"^RED FLAG\b")
RED_FLAG_END = re.compile(r"SESSION STARTED|SESSION RESUMED|STANDING START|ROLLING START")
CHEQUERED = re.compile(r"CHEQUERED FLAG|SESSION FINISHED")
NO_PARAMS = hashlib.sha1(b"{}").hexdigest()
OPENF1_FIRST_SEASON = 2023


def telemetry_state(session, now=None):
    if Lap.objects.filter(session=session).exists():
        return "ready"
    if session.event.season == (now or timezone.now()).year:
        return "pending"
    return "missing"


def seconds_to_ms(value):
    return round(value * 1000) if value is not None else None


class PitStopClassifier:
    def interruptions(self, race_control):
        found = []
        current = {}

        def start(kind, row):
            if kind not in current:
                current[kind] = SessionInterruption(kind=kind, lap=row.get("lap_number"), started_at=row["at"])

        def end(kind, at):
            interruption = current.pop(kind, None)
            if interruption is not None:
                interruption.ended_at = at
                found.append(interruption)

        rows = [{**row, "at": parse_utc(row.get("date"))} for row in race_control if row.get("date")]
        for row in sorted(rows, key=lambda r: r["at"]):
            message = (row.get("message") or "").upper()
            at = row["at"]
            if RED_FLAG.search(message) or message == "SESSION ABORTED":
                end(SessionInterruption.Kind.SAFETY_CAR, at)
                end(SessionInterruption.Kind.VSC, at)
                start(SessionInterruption.Kind.RED_FLAG, row)
            elif RED_FLAG_END.search(message):
                end(SessionInterruption.Kind.RED_FLAG, at)
            elif row.get("category") == "SafetyCar":
                if "VSC" in message or "VIRTUAL" in message:
                    if "DEPLOYED" in message:
                        start(SessionInterruption.Kind.VSC, row)
                    elif "ENDING" in message:
                        end(SessionInterruption.Kind.VSC, at)
                elif "DEPLOYED" in message:
                    start(SessionInterruption.Kind.SAFETY_CAR, row)
                elif "IN THIS LAP" in message:
                    end(SessionInterruption.Kind.SAFETY_CAR, at)
            elif CHEQUERED.search(message):
                for kind in list(current):
                    end(kind, at)
        found.extend(current.values())
        return sorted(found, key=attrgetter("started_at"))

    def classify(self, pit, race_start, interruptions):
        pit_out = parse_utc(pit.get("date"))
        duration = pit.get("pit_duration")
        if pit_out is None or duration is None or (race_start and pit_out < race_start):
            return None
        pit_in = pit_out - timedelta(seconds=duration)
        for interruption in interruptions:
            if interruption.kind != SessionInterruption.Kind.RED_FLAG:
                continue
            if interruption.started_at <= pit_in and (interruption.ended_at is None or pit_in <= interruption.ended_at):
                return PitStop.Kind.RED_FLAG
        return PitStop.Kind.REGULAR


class TelemetrySyncService:
    def __init__(self, openf1=None, classifier=None):
        self.openf1 = openf1 or OpenF1Client()
        self.classifier = classifier or PitStopClassifier()

    def sync_session(self, session):
        event = session.event
        run = SyncRun(
            source=SyncRun.Source.OPENF1,
            task=f"sync_f1_telemetry {event.season} r{event.round} {session.type}",
            started_at=timezone.now(),
        )
        if not session.openf1_session_key:
            run.status = SyncRun.Status.ERROR
            run.message = "No OpenF1 session key yet"
            return self._finish(run)

        key = session.openf1_session_key
        try:
            drivers = self._drivers(key)
            laps = self.openf1.laps(key)
            stints = self.openf1.stints(key)
            pits = self.openf1.pit(key)
            race_control = self.openf1.race_control(key)
        except requests.RequestException as exc:
            response = getattr(exc, "response", None)
            run.http_status = response.status_code if response is not None else None
            run.status = SyncRun.Status.ERROR
            run.message = str(exc)[:1000]
            return self._finish(run)

        interruptions = self.classifier.interruptions(race_control)
        race_start = self._race_start(session, race_control)
        with transaction.atomic():
            for counts in (
                self._save_laps(session, laps, drivers),
                self._save_stints(session, stints, drivers),
                self._save_pit_stops(session, pits, drivers, race_start, interruptions),
                self._save_interruptions(session, interruptions, bool(race_control)),
                self._save_race_control(session, race_control),
            ):
                run.created_count += counts[0]
                run.updated_count += counts[1]

        if run.created_count or run.updated_count:
            AnalyticsResult.objects.filter(
                session=session, kind__in=[AnalyticsResult.Kind.PACE, AnalyticsResult.Kind.TELEMETRY]
            ).delete()
        unknown = sum(1 for row in stints if row.get("compound") not in Stint.Compound.values)
        run.status = SyncRun.Status.OK
        if not laps:
            run.status = SyncRun.Status.PARTIAL
            run.message = "OpenF1 has no laps for this session yet"
        elif unknown:
            run.status = SyncRun.Status.PARTIAL
            run.message = f"OpenF1 has no tyre compound for {unknown} stints yet"
        return self._finish(run)

    @staticmethod
    def _race_start(session, race_control):
        started = [
            parse_utc(row["date"])
            for row in race_control
            if row.get("date") and (row.get("message") or "").upper() == "SESSION STARTED"
        ]
        candidates = [time for time in [session.start_time, min(started, default=None)] if time]
        return min(candidates, default=None)

    def _drivers(self, session_key):
        drivers = {}
        for row in self.openf1.drivers(session_key):
            driver = Driver.objects.filter(code=row.get("name_acronym")).order_by("-id").first()
            if driver is not None:
                drivers[row["driver_number"]] = driver
        return drivers

    def _save_laps(self, session, rows, drivers):
        laps = [
            Lap(
                session=session,
                driver=drivers[row["driver_number"]],
                lap_number=row["lap_number"],
                lap_time_ms=seconds_to_ms(row.get("lap_duration")),
                sector1_ms=seconds_to_ms(row.get("duration_sector_1")),
                sector2_ms=seconds_to_ms(row.get("duration_sector_2")),
                sector3_ms=seconds_to_ms(row.get("duration_sector_3")),
                is_pit_out_lap=bool(row.get("is_pit_out_lap")),
                started_at=parse_utc(row.get("date_start")),
            )
            for row in rows
            if row.get("driver_number") in drivers
        ]
        fields = ["lap_time_ms", "sector1_ms", "sector2_ms", "sector3_ms", "is_pit_out_lap", "started_at"]
        return self._sync(Lap, session, laps, attrgetter("driver_id", "lap_number"), fields, bool(rows))

    def _save_stints(self, session, rows, drivers):
        compounds = set(Stint.Compound.values)
        stints = [
            Stint(
                session=session,
                driver=drivers[row["driver_number"]],
                stint_number=row["stint_number"],
                compound=row["compound"] if row.get("compound") in compounds else "",
                lap_start=row["lap_start"],
                lap_end=row.get("lap_end"),
                tyre_age_at_start=row.get("tyre_age_at_start"),
            )
            for row in rows
            if row.get("driver_number") in drivers and row.get("lap_start")
        ]
        fields = ["compound", "lap_start", "lap_end", "tyre_age_at_start"]
        return self._sync(Stint, session, stints, attrgetter("driver_id", "stint_number"), fields, bool(rows))

    def _save_pit_stops(self, session, rows, drivers, race_start, interruptions):
        stops = []
        for row in rows:
            if row.get("driver_number") not in drivers:
                continue
            kind = self.classifier.classify(row, race_start, interruptions)
            if kind is None:
                continue
            pit_out = parse_utc(row["date"])
            stops.append(
                PitStop(
                    session=session,
                    driver=drivers[row["driver_number"]],
                    lap=row["lap_number"],
                    pit_in_at=pit_out - timedelta(seconds=row["pit_duration"]),
                    pit_out_at=pit_out,
                    duration_s=Decimal(str(round(row["pit_duration"], 2))),
                    kind=kind,
                )
            )
        fields = ["lap", "pit_in_at", "duration_s", "kind"]
        return self._sync(PitStop, session, stops, attrgetter("driver_id", "pit_out_at"), fields, bool(rows))

    def _save_interruptions(self, session, interruptions, complete):
        for interruption in interruptions:
            interruption.session = session
        key = attrgetter("kind", "started_at")
        return self._sync(SessionInterruption, session, interruptions, key, ["lap", "ended_at"], complete)

    @staticmethod
    def _save_race_control(session, rows):
        if not rows:
            return 0, 0
        messages = [
            {
                "date": row.get("date"),
                "lap": row.get("lap_number"),
                "category": row.get("category"),
                "flag": row.get("flag"),
                "driver_number": row.get("driver_number"),
                "message": row.get("message"),
            }
            for row in sorted(rows, key=lambda row: row.get("date") or "")
            if row.get("flag") != "BLUE"
        ]
        data = {"messages": messages}
        result = AnalyticsResult.objects.filter(
            session=session, kind=AnalyticsResult.Kind.RACE_CONTROL, params_hash=NO_PARAMS
        ).first()
        if result is None:
            AnalyticsResult.objects.create(
                session=session, kind=AnalyticsResult.Kind.RACE_CONTROL, params_hash=NO_PARAMS, params={}, data=data
            )
            return 1, 0
        if result.data == data:
            return 0, 0
        result.data = data
        result.save(update_fields=["data"])
        return 0, 1

    @staticmethod
    def _sync(model, session, objects, key, fields, complete):
        existing = {key(obj): obj for obj in model.objects.filter(session=session)}
        created, changed = [], []
        for obj in objects:
            old = existing.pop(key(obj), None)
            if old is None:
                created.append(obj)
            elif any(getattr(old, name) != getattr(obj, name) for name in fields):
                for name in fields:
                    setattr(old, name, getattr(obj, name))
                changed.append(old)
        model.objects.bulk_create(created)
        if changed:
            model.objects.bulk_update(changed, fields)
        removed = 0
        if complete and existing:
            removed, _ = model.objects.filter(pk__in=[obj.pk for obj in existing.values()]).delete()
        return len(created), len(changed) + removed

    def _finish(self, run):
        http = getattr(self.openf1, "http", None)
        if http is not None:
            if run.http_status is None:
                run.http_status = http.last_status
            if http.rate_limited:
                run.message = "\n".join(filter(None, [run.message, f"429 Too Many Requests: {http.rate_limited}"]))
                http.rate_limited = 0
        run.finished_at = timezone.now()
        run.save()
        return run
