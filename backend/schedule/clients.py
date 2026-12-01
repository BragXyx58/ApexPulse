import time

import requests


class HttpClient:
    def __init__(self, min_interval_s=1.0, timeout=20, retries=2):
        self.min_interval_s = min_interval_s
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
        passed = time.monotonic() - self._last_request_at
        if passed < self.min_interval_s:
            time.sleep(self.min_interval_s - passed)
        self._last_request_at = time.monotonic()

    def _retry_on_429(self, response):
        retry_after = response.headers.get("Retry-After", "")
        time.sleep(int(retry_after) if retry_after.isdigit() else 60)


class JolpicaClient:
    base_url = "https://api.jolpi.ca/ergast/f1"

    def __init__(self, http=None):
        self.http = http or HttpClient(min_interval_s=1)

    def calendar(self, season):
        return self.http.get_json(f"{self.base_url}/{season}.json", {"limit": 100})


class TheSportsDBClient:
    base_url = "https://www.thesportsdb.com/api/v1/json"

    def __init__(self, api_key, http=None, min_interval_s=6):
        self.api_key = api_key
        self.http = http or HttpClient(min_interval_s=min_interval_s)

    def events_round(self, league_id, season, round):
        return self.http.get_json(
            f"{self.base_url}/{self.api_key}/eventsround.php",
            {"id": league_id, "r": round, "s": season},
        )
