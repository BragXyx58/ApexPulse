import re
from collections import Counter
from dataclasses import dataclass, field
from datetime import date, datetime, timezone

import requests
from django.conf import settings

from .clients import JolpicaClient, TheSportsDBClient
from .models import Series, Session


@dataclass
class CircuitDTO:
    name: str
    locality: str = ""
    country: str = ""
    latitude: str | None = None
    longitude: str | None = None
    jolpica_id: str | None = None
    tsdb_venue_id: str = ""


@dataclass
class SessionDTO:
    type: str
    name: str
    start_time: datetime | None
    external_id: str


@dataclass
class EventDTO:
    series_code: str
    season: int
    round: int
    name: str
    external_id: str
    start_date: date
    end_date: date
    circuit: CircuitDTO | None = None
    sessions: list[SessionDTO] = field(default_factory=list)
    logo_url: str = ""


class ScheduleProvider:
    source = ""

    def __init__(self):
        self.errors = []

    def fetch_events(self, series, season):
        raise NotImplementedError


class ManualProvider(ScheduleProvider):
    source = Series.Source.MANUAL

    def fetch_events(self, series, season):
        return []


COUNTRIES = {
    "USA": "United States",
    "United States of America": "United States",
    "UK": "United Kingdom",
    "Great Britain": "United Kingdom",
    "UAE": "United Arab Emirates",
    "The Netherlands": "Netherlands",
    "Korea": "South Korea",
}


def normalize_country(name):
    name = (name or "").strip()
    return COUNTRIES.get(name, name)


def parse_utc(value):
    if not value:
        return None
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


class JolpicaScheduleProvider(ScheduleProvider):
    source = Series.Source.JOLPICA

    SESSIONS = [
        ("FirstPractice", Session.Type.FP1),
        ("SecondPractice", Session.Type.FP2),
        ("ThirdPractice", Session.Type.FP3),
        ("SprintQualifying", Session.Type.SPRINT_QUALI),
        ("SprintShootout", Session.Type.SPRINT_QUALI),
        ("Sprint", Session.Type.SPRINT),
        ("Qualifying", Session.Type.QUALIFYING),
    ]

    def __init__(self, client=None):
        super().__init__()
        self.client = client or JolpicaClient()

    def fetch_events(self, series, season):
        data = self.client.calendar(season)
        return [self._event(series, season, race) for race in data["MRData"]["RaceTable"]["Races"]]

    def _event(self, series, season, race):
        sessions = []
        dates = [date.fromisoformat(race["date"])]
        for key, session_type in self.SESSIONS:
            if key in race:
                sessions.append(self._session(session_type, race[key]))
                dates.append(date.fromisoformat(race[key]["date"]))
        sessions.append(self._session(Session.Type.RACE, race))

        circuit = race["Circuit"]
        location = circuit.get("Location", {})
        return EventDTO(
            series_code=series.code,
            season=season,
            round=int(race["round"]),
            name=race["raceName"],
            external_id=f"{season}-{race['round']}",
            start_date=min(dates),
            end_date=max(dates),
            circuit=CircuitDTO(
                name=circuit["circuitName"],
                locality=location.get("locality", ""),
                country=normalize_country(location.get("country")),
                latitude=location.get("lat"),
                longitude=location.get("long"),
                jolpica_id=circuit["circuitId"],
            ),
            sessions=sorted(sessions, key=lambda s: (s.start_time is None, s.start_time)),
        )

    def _session(self, session_type, data):
        start = None
        if data.get("time"):
            start = parse_utc(f"{data['date']}T{data['time']}")
        return SessionDTO(
            type=session_type,
            name=Session.Type(session_type).label,
            start_time=start,
            external_id=session_type,
        )


SUFFIX = re.compile(
    r"\s+("
    r"(free )?practice( \d)?|high line and final practice|final practice|warm ?up"
    r"|sprint qualifying|sprint shootout|sprint race|sprint"
    r"|superpole race|superpole|hyperpole( - .+)?|qualifying( \d)?( - .+)?"
    r"|race( \d)?"
    r")$",
    re.IGNORECASE,
)


def classify(part):
    text = part.lower()
    if text in ("", "gp", "grand prix", "race") or re.fullmatch(r"race \d", text):
        return Session.Type.RACE
    if text in ("sprint qualifying", "sprint shootout"):
        return Session.Type.SPRINT_QUALI
    if text in ("sprint", "sprint race", "superpole race"):
        return Session.Type.SPRINT
    if text.startswith(("qualifying", "hyperpole")) or text == "superpole":
        return Session.Type.QUALIFYING
    number = re.fullmatch(r"(free )?practice (\d)", text)
    if number and number.group(2) in "123":
        return f"FP{number.group(2)}"
    return Session.Type.OTHER


class TheSportsDBProvider(ScheduleProvider):
    source = Series.Source.THESPORTSDB
    max_rounds = 30

    def __init__(self, client=None, api_key=None, delay_s=6):
        super().__init__()
        self.api_key = api_key or settings.THESPORTSDB_API_KEY
        self.delay_s = delay_s
        self.client = client or TheSportsDBClient(self.api_key, min_interval_s=delay_s)

    def fetch_events(self, series, season):
        events = []
        empty_in_row = 0
        for round in range(1, self.max_rounds + 1):
            try:
                rows = self._fetch_round(series.external_id, season, round)
            except requests.RequestException as exc:
                self.errors.append(f"round {round}: {exc}")
                continue
            if not rows:
                empty_in_row += 1
                if empty_in_row == 2:
                    break
                continue
            empty_in_row = 0
            if not any(row.get("dateEvent") for row in rows):
                self.errors.append(f"round {round}: no dates")
                continue
            events.append(self._event(series, season, round, rows))
        return events

    def _fetch_round(self, league_id, season, round):
        data = self.client.events_round(league_id, season, round)
        return data.get("events") or []

    def _event(self, series, season, round, rows):
        name = self._event_name(rows)
        sessions = []
        for row in rows:
            part = row["strEvent"][len(name):].strip() if row["strEvent"].startswith(name) else row["strEvent"]
            session_type = classify(part)
            sessions.append(
                SessionDTO(
                    type=session_type,
                    name=(part if session_type != Session.Type.RACE or part.lower().startswith("race") else "Race")[:50],
                    start_time=parse_utc(row.get("strTimestamp")),
                    external_id=str(row["idEvent"]),
                )
            )

        dates = [date.fromisoformat(row["dateEvent"]) for row in rows if row.get("dateEvent")]
        first = rows[0]
        return EventDTO(
            series_code=series.code,
            season=season,
            round=round,
            name=name[:150],
            external_id=f"{series.external_id}-{season}-{round}",
            start_date=min(dates),
            end_date=max(dates),
            circuit=CircuitDTO(
                name=first.get("strVenue") or "",
                locality=first.get("strCity") or "",
                country=normalize_country(first.get("strCountry")),
                tsdb_venue_id=str(first.get("idVenue") or ""),
            ) if first.get("strVenue") else None,
            sessions=sorted(sessions, key=lambda s: (s.start_time is None, s.start_time)),
            logo_url=first.get("strLeagueBadge") or "",
        )

    def _event_name(self, rows):
        names = Counter(SUFFIX.sub("", row["strEvent"]).strip() for row in rows)
        top = max(names.values())
        return min((name for name, count in names.items() if count == top), key=len)


PROVIDERS = {
    Series.Source.JOLPICA: JolpicaScheduleProvider,
    Series.Source.THESPORTSDB: TheSportsDBProvider,
    Series.Source.MANUAL: ManualProvider,
}


def get_provider(series):
    return PROVIDERS[series.source]()
