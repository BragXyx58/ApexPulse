import math
import time

import requests
from django.core.cache import cache


class HttpClient:
    def __init__(self, min_interval_s=1.0, timeout=20, retries=2, name=None):
        self.min_interval_s = min_interval_s
        self.name = name
        self.timeout = timeout
        self.retries = retries
        self.last_status = None
        self.rate_limited = 0
        self._last_request_at = 0.0
        self._session = requests.Session()
        self._session.headers["User-Agent"] = "ApexPulse/1.0"

    def get_json(self, url, params=None):
        for attempt in range(self.retries + 1):
            self._wait_rate_limit()
            response = self._session.get(url, params=params, timeout=self.timeout)
            self.last_status = response.status_code
            if response.status_code == 429 and attempt < self.retries:
                self.rate_limited += 1
                self._retry_on_429(response)
                continue
            response.raise_for_status()
            return response.json()

    def _wait_rate_limit(self):
        if self.name and self.min_interval_s:
            self._wait_shared_slot()
            return
        passed = time.monotonic() - self._last_request_at
        if passed < self.min_interval_s:
            time.sleep(self.min_interval_s - passed)
        self._last_request_at = time.monotonic()

    def _wait_shared_slot(self):
        ttl = math.ceil(self.min_interval_s) * 2
        while True:
            now = time.time()
            slot = int(now // self.min_interval_s)
            if cache.add(f"rate:{self.name}:{slot}", 1, ttl):
                return
            time.sleep((slot + 1) * self.min_interval_s - now)

    def _retry_on_429(self, response):
        retry_after = response.headers.get("Retry-After", "")
        time.sleep(int(retry_after) if retry_after.isdigit() else 60)


class JolpicaClient:
    base_url = "https://api.jolpi.ca/ergast/f1"

    def __init__(self, http=None):
        self.http = http or HttpClient(min_interval_s=1, name="jolpica")

    def calendar(self, season):
        return self.http.get_json(f"{self.base_url}/{season}.json", {"limit": 100})

    def results(self, season, round, kind="results"):
        return self.http.get_json(f"{self.base_url}/{season}/{round}/{kind}.json", {"limit": 100})

    def standings(self, season, round=None, kind="driverStandings"):
        path = f"{season}/{round}" if round else str(season)
        return self.http.get_json(f"{self.base_url}/{path}/{kind}.json", {"limit": 100})

    def driver_seasons(self, driver_id):
        return self.http.get_json(f"{self.base_url}/drivers/{driver_id}/seasons.json", {"limit": 100})


class OpenF1Client:
    base_url = "https://api.openf1.org/v1"

    def __init__(self, http=None):
        self.http = http or HttpClient(min_interval_s=2, name="openf1")

    def sessions(self, year):
        return self._get("sessions", {"year": year})

    def session_result(self, session_key):
        return self._get("session_result", {"session_key": session_key})

    def drivers(self, session_key):
        return self._get("drivers", {"session_key": session_key})

    def laps(self, session_key):
        return self._get("laps", {"session_key": session_key})

    def stints(self, session_key):
        return self._get("stints", {"session_key": session_key})

    def pit(self, session_key):
        return self._get("pit", {"session_key": session_key})

    def race_control(self, session_key):
        return self._get("race_control", {"session_key": session_key})

    def car_data(self, session_key, driver, start, end):
        params = {
            "session_key": session_key,
            "driver_number": driver,
            "date>": start.isoformat(),
            "date<": end.isoformat(),
        }
        return self._get("car_data", params)

    def weather(self, session_key):
        return self._get("weather", {"session_key": session_key})

    def _get(self, path, params):
        try:
            return self.http.get_json(f"{self.base_url}/{path}", params)
        except requests.HTTPError as exc:
            if exc.response is not None and exc.response.status_code == 404:
                return []
            raise


class TheSportsDBClient:
    base_url = "https://www.thesportsdb.com/api/v1/json"

    def __init__(self, api_key, http=None, min_interval_s=6):
        self.api_key = api_key
        self.http = http or HttpClient(min_interval_s=min_interval_s, name="thesportsdb")

    def events_round(self, league_id, season, round):
        return self.http.get_json(
            f"{self.base_url}/{self.api_key}/eventsround.php",
            {"id": league_id, "r": round, "s": season},
        )
