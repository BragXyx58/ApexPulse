from datetime import date, timedelta
from decimal import Decimal

import requests
from django.db import transaction
from django.utils import timezone

from schedule.clients import JolpicaClient, OpenF1Client
from schedule.models import Series, Session, SyncRun
from schedule.providers import parse_utc

from .models import Constructor, ConstructorStanding, Driver, DriverSeason, DriverStanding, SessionResult

JOLPICA_RESULTS = [
    (Session.Type.QUALIFYING, "qualifying", "QualifyingResults"),
    (Session.Type.SPRINT, "sprint", "SprintResults"),
    (Session.Type.RACE, "results", "Results"),
]

OPENF1_RESULTS = [Session.Type.FP1, Session.Type.FP2, Session.Type.FP3, Session.Type.SPRINT_QUALI]

MAIN_SESSIONS = [Session.Type.RACE, Session.Type.QUALIFYING]

OPENF1_SESSIONS = {
    "Practice 1": Session.Type.FP1,
    "Practice 2": Session.Type.FP2,
    "Practice 3": Session.Type.FP3,
    "Sprint Qualifying": Session.Type.SPRINT_QUALI,
    "Sprint Shootout": Session.Type.SPRINT_QUALI,
    "Sprint": Session.Type.SPRINT,
    "Qualifying": Session.Type.QUALIFYING,
    "Race": Session.Type.RACE,
}


def lap_ms(value):
    if not value:
        return None
    minutes, _, seconds = value.rpartition(":")
    return round((int(minutes or 0) * 60 + float(seconds)) * 1000)


def format_lap(ms):
    minutes, rest = divmod(ms, 60000)
    return f"{minutes}:{rest / 1000:06.3f}"


def apply(obj, values):
    changed = False
    for name, value in values.items():
        if getattr(obj, name) != value:
            setattr(obj, name, value)
            changed = True
    return changed


def number(value):
    return int(value) if value not in (None, "") else None


class F1ResultsSyncService:
    def __init__(self, jolpica=None, openf1=None, history=False):
        self.jolpica = jolpica or JolpicaClient()
        self.openf1 = openf1 or OpenF1Client()
        self.history = history
        self.new_drivers = []
        self._openf1_sessions = {}
        self._openf1_drivers = {}
        self._final_standings = {}

    def sync_event(self, event):
        run = SyncRun(
            source=Series.Source.JOLPICA,
            task=f"sync_f1_results {event.season} r{event.round}",
            started_at=timezone.now(),
        )
        errors = []
        sessions = {session.type: session for session in event.sessions.all()}

        try:
            for session_type, kind, key in JOLPICA_RESULTS:
                session = sessions.get(session_type)
                if session is None:
                    continue
                races = self.jolpica.results(event.season, event.round, kind)["MRData"]["RaceTable"]["Races"]
                if not races:
                    errors.append(f"{session.name}: no results yet")
                    continue
                self._count(run, self._upsert_results(session, races[0][key]))
            self._count(run, self._upsert_standings(event, self._standings(event, "driverStandings")))
            self._count(run, self._upsert_standings(event, self._standings(event, "constructorStandings")))
        except requests.RequestException as exc:
            response = getattr(exc, "response", None)
            run.http_status = response.status_code if response is not None else None
            run.status = SyncRun.Status.ERROR
            run.message = str(exc)[:1000]
            return self._finish(run)

        try:
            self.link_sessions(event)
            if not self.history:
                self._update_photos_and_colors(event)
            for session_type in OPENF1_RESULTS:
                session = sessions.get(session_type)
                if session is not None:
                    session.refresh_from_db(fields=["openf1_session_key"])
                    if session.openf1_session_key:
                        self._count(run, self.sync_practice_results(session))
        except requests.RequestException as exc:
            errors.append(f"OpenF1: {exc}")

        for driver in self.new_drivers:
            try:
                run.created_count += self.sync_career(driver)
            except requests.RequestException as exc:
                errors.append(f"Career of {driver}: {exc}")
        self.new_drivers = []

        run.status = SyncRun.Status.PARTIAL if errors else SyncRun.Status.OK
        run.message = "\n".join(errors)[:1000]
        return self._finish(run)

    def sync_career(self, driver):
        seasons = self.jolpica.driver_seasons(driver.jolpica_id)["MRData"]["SeasonTable"]["Seasons"]
        known = set(driver.seasons.values_list("season", flat=True))
        created = 0
        for item in seasons:
            season = int(item["season"])
            if season in known:
                continue
            row = self._season_standings(season).get(driver.jolpica_id)
            if row is None:
                continue
            DriverSeason.objects.create(driver=driver, season=season, **self._season_values(row))
            created += 1
        return created

    @transaction.atomic
    def sync_practice_results(self, session):
        rows = self.openf1.session_result(session.openf1_session_key)
        drivers = {row["driver_number"]: row for row in self.openf1.drivers(session.openf1_session_key)}
        teams = self._teams(session.event)
        results = []
        for row in rows:
            info = drivers.get(row["driver_number"])
            constructor = teams.get(info["team_name"]) if info else None
            if constructor is None:
                continue
            driver = self._openf1_driver(info)
            best = row.get("duration")
            if isinstance(best, list):
                best = min((value for value in best if value), default=None)
            best_ms = round(best * 1000) if best else None
            status = "DSQ" if row.get("dsq") else "DNS" if row.get("dns") else "DNF" if row.get("dnf") else ""
            position = row.get("position")
            results.append(
                (
                    driver,
                    {
                        "constructor": constructor,
                        "position": position,
                        "position_text": str(position) if position else status,
                        "grid": None,
                        "laps": row.get("number_of_laps"),
                        "points": Decimal("0"),
                        "status": status,
                        "race_time": format_lap(best_ms) if best_ms else "",
                        "fastest_lap_ms": best_ms,
                    },
                )
            )
        return self._save_results(session, results)

    @transaction.atomic
    def _upsert_results(self, session, rows):
        results = []
        for row in rows:
            driver = self._driver(row["Driver"])
            constructor = self._constructor(row["Constructor"])
            if session.type == Session.Type.QUALIFYING:
                best = next((row[q] for q in ("Q3", "Q2", "Q1") if row.get(q)), "")
                values = {
                    "position": int(row["position"]),
                    "position_text": row["position"],
                    "grid": None,
                    "laps": None,
                    "points": Decimal("0"),
                    "status": "",
                    "race_time": best,
                    "fastest_lap_ms": lap_ms(best),
                }
            else:
                position_text = row.get("positionText", "")
                values = {
                    "position": int(row["position"]) if position_text.isdigit() else None,
                    "position_text": position_text,
                    "grid": number(row.get("grid")),
                    "laps": number(row.get("laps")),
                    "points": Decimal(row.get("points", "0")),
                    "status": row.get("status", ""),
                    "race_time": row.get("Time", {}).get("time", ""),
                    "fastest_lap_ms": lap_ms(row.get("FastestLap", {}).get("Time", {}).get("time")),
                }
            results.append((driver, {"constructor": constructor, **values}))
        return self._save_results(session, results)

    def _save_results(self, session, results):
        created = updated = 0
        existing = {result.driver_id: result for result in session.results.all()}
        for driver, values in results:
            result = existing.pop(driver.pk, None)
            if result is None:
                SessionResult.objects.create(session=session, driver=driver, **values)
                created += 1
            elif apply(result, values):
                result.save()
                updated += 1
        if results and existing:
            SessionResult.objects.filter(pk__in=[result.pk for result in existing.values()]).delete()
            updated += len(existing)
        return created, updated

    def _standings(self, event, kind):
        lists = self.jolpica.standings(event.season, event.round, kind)["MRData"]["StandingsTable"]["StandingsLists"]
        if not lists or lists[0].get("round") != str(event.round):
            return []
        key = "DriverStandings" if kind == "driverStandings" else "ConstructorStandings"
        return lists[0][key]

    @transaction.atomic
    def _upsert_standings(self, event, rows):
        created = updated = 0
        later = DriverStanding.objects.filter(
            event__series=event.series, event__season=event.season, event__round__gt=event.round
        ).exists()
        for row in rows:
            if not row.get("position"):
                continue
            values = {
                "position": int(row["position"]),
                "points": Decimal(row["points"]),
                "wins": int(row["wins"]),
            }
            if "Driver" in row:
                driver = self._driver(row["Driver"])
                standing, is_new = DriverStanding.objects.get_or_create(event=event, driver=driver, defaults=values)
                season, season_new = DriverSeason.objects.get_or_create(
                    driver=driver, season=event.season, defaults=self._season_values(row)
                )
                if not season_new and not later and apply(season, self._season_values(row)):
                    season.save()
            else:
                constructor = self._constructor(row["Constructor"])
                standing, is_new = ConstructorStanding.objects.get_or_create(
                    event=event, constructor=constructor, defaults=values
                )
            if is_new:
                created += 1
            elif apply(standing, values):
                standing.save()
                updated += 1
        return created, updated

    def _season_standings(self, season):
        if season not in self._final_standings:
            lists = self.jolpica.standings(season)["MRData"]["StandingsTable"]["StandingsLists"]
            rows = lists[0]["DriverStandings"] if lists else []
            self._final_standings[season] = {row["Driver"]["driverId"]: row for row in rows}
        return self._final_standings[season]

    @staticmethod
    def _season_values(row):
        return {
            "team_name": " / ".join(team["name"] for team in row.get("Constructors", [])),
            "position": number(row.get("position")),
            "points": Decimal(row["points"]),
            "wins": int(row["wins"]),
        }

    def _driver(self, data):
        values = {
            "number": number(data.get("permanentNumber")),
            "code": data.get("code", ""),
            "first_name": data["givenName"],
            "last_name": data["familyName"],
            "nationality": data.get("nationality", ""),
            "date_of_birth": date.fromisoformat(data["dateOfBirth"]) if data.get("dateOfBirth") else None,
        }
        driver = Driver.objects.filter(jolpica_id=data["driverId"]).first()
        if driver is None and values["code"]:
            driver = Driver.objects.filter(jolpica_id__startswith="openf1-", code=values["code"]).first()
        if driver is None:
            driver = Driver.objects.create(jolpica_id=data["driverId"], **values)
            self.new_drivers.append(driver)
        elif apply(driver, {"jolpica_id": data["driverId"], **values}):
            driver.save()
        return driver

    def _openf1_driver(self, row):
        code = row.get("name_acronym") or ""
        driver = Driver.objects.filter(code=code).order_by("-id").first() if code else None
        if driver is None:
            driver = Driver.objects.create(
                jolpica_id=f"openf1-{code.lower() or row['driver_number']}",
                number=row["driver_number"],
                code=code,
                first_name=row.get("first_name") or "",
                last_name=row.get("last_name") or row.get("full_name", ""),
                headshot_url=row.get("headshot_url") or "",
            )
        return driver

    @staticmethod
    def _constructor(data):
        values = {"name": data["name"], "nationality": data.get("nationality", "")}
        constructor, created = Constructor.objects.get_or_create(jolpica_id=data["constructorId"], defaults=values)
        if not created and apply(constructor, values):
            constructor.save()
        return constructor

    def link_sessions(self, event):
        if event.season not in self._openf1_sessions:
            self._openf1_sessions[event.season] = self.openf1.sessions(event.season)
        sessions = list(event.sessions.all())
        for row in self._openf1_sessions[event.season]:
            session_type = OPENF1_SESSIONS.get(row["session_name"])
            start = parse_utc(row.get("date_start"))
            if session_type is None or start is None:
                continue
            session = next(
                (
                    s
                    for s in sessions
                    if s.type == session_type and s.start_time and abs(s.start_time - start) <= timedelta(hours=36)
                ),
                None,
            )
            if session is None:
                continue
            values = {"openf1_session_key": row["session_key"]}
            if abs(session.start_time - start) > timedelta(minutes=1):
                values["start_time"] = start
            if not apply(session, values):
                continue
            Session.objects.filter(openf1_session_key=row["session_key"]).exclude(pk=session.pk).update(
                openf1_session_key=None
            )
            session.save(update_fields=[*values, "updated_at"])

    def _event_drivers(self, event):
        session = (
            event.sessions.filter(openf1_session_key__isnull=False, type__in=MAIN_SESSIONS)
            .order_by("-start_time")
            .first()
        )
        if session is None:
            return []
        key = session.openf1_session_key
        if key not in self._openf1_drivers:
            self._openf1_drivers[key] = self.openf1.drivers(key)
        return self._openf1_drivers[key]

    def _update_photos_and_colors(self, event):
        teams = {}
        for row in self._event_drivers(event):
            driver = Driver.objects.filter(code=row.get("name_acronym")).order_by("-id").first()
            if driver is None:
                continue
            if row.get("headshot_url") and driver.headshot_url != row["headshot_url"]:
                driver.headshot_url = row["headshot_url"]
                driver.save(update_fields=["headshot_url"])
            result = driver.results.filter(session__event=event).select_related("constructor").first()
            if result and row.get("team_colour"):
                teams[result.constructor] = f"#{row['team_colour'].upper()}"
        for constructor, color in teams.items():
            if constructor.color != color:
                constructor.color = color
                constructor.save(update_fields=["color"])

    def _teams(self, event):
        teams = {}
        for row in self._event_drivers(event):
            result = (
                SessionResult.objects.filter(session__event=event, driver__code=row.get("name_acronym"))
                .select_related("constructor")
                .first()
            )
            if result:
                teams[row["team_name"]] = result.constructor
        return teams

    @staticmethod
    def _count(run, counts):
        created, updated = counts
        run.created_count += created
        run.updated_count += updated

    def _finish(self, run):
        http = getattr(self.jolpica, "http", None)
        if http is not None:
            if run.http_status is None:
                run.http_status = http.last_status
            if http.rate_limited:
                run.message = "\n".join(filter(None, [run.message, f"429 Too Many Requests: {http.rate_limited}"]))
                http.rate_limited = 0
        run.finished_at = timezone.now()
        run.save()
        return run
