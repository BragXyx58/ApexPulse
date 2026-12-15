import base64
import hashlib
import io
import json
import os
import shutil
import tempfile
from dataclasses import dataclass
from pathlib import Path

from django.conf import settings
from django.core.files.base import ContentFile
from django.db import transaction
from django.template.loader import render_to_string
from django.utils import timezone
from matplotlib.figure import Figure
from matplotlib.ticker import MaxNLocator
from weasyprint import HTML

from analytics.services import AnalyticsService
from f1.models import ConstructorStanding, DriverStanding, Lap, PitStop, SessionResult
from schedule.models import Event, Session

from .models import RaceReport

ACCENT = "#ff4d1f"
FALLBACK = "#9aa1ad"
DARK_TEXT = "#14100e"
OUTCOMES = {"R": "NC", "N": "NC", "D": "DQ", "W": "WD", "E": "EX", "F": "DNQ"}
THEMES = {
    "light": {"page": "#ffffff", "surface": "#f4f5f7", "ink": "#14161a", "muted": "#6b7280", "line": "#e6e8ec"},
    "dark": {"page": "#0f1115", "surface": "#1b1e24", "ink": "#f2f3f5", "muted": "#9aa1ad", "line": "#2c3038"},
}
FADED = 0.3
COMPOUNDS = {"SOFT": "#da291c", "MEDIUM": "#f5c518", "HARD": "#eceef2", "INTERMEDIATE": "#2fa84f", "WET": "#2f6fd6"}
HARD_ON_LIGHT = "#cdd1d8"
PACE_DRIVERS = 4
SLOW_LAP = 1.07
FASTEST_STOPS = 5


class ReportError(Exception):
    pass


@dataclass(frozen=True)
class ReportStyle:
    theme: str = "light"
    accent: str = ""
    accent_team: str = ""
    drivers: tuple = ()
    teams: tuple = ()
    analytics: bool = True
    dated: bool = True

    @property
    def is_default(self):
        return self == DEFAULT_STYLE

    def key(self, version):
        data = [
            self.theme,
            self.accent_team,
            sorted(self.drivers),
            sorted(self.teams),
            self.analytics,
            self.dated,
            version.isoformat(),
        ]
        return hashlib.sha1(json.dumps(data).encode()).hexdigest()[:20]


DEFAULT_STYLE = ReportStyle()


def long_date(value):
    return f"{value.day} {value:%B %Y}"


def points(value):
    return f"{float(value):g}"


def lap_time(ms):
    if not ms:
        return ""
    minutes, rest = divmod(ms, 60000)
    return f"{minutes}:{rest / 1000:06.3f}"


def position_label(result):
    if result.position:
        return str(result.position)
    return OUTCOMES.get(result.position_text, result.position_text or "NC")


def team_color(constructor):
    return constructor.color if constructor and constructor.color else FALLBACK


def channels(hex_color):
    value = int(hex_color[1:], 16)
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255]


def luminance(hex_color):
    def linear(channel):
        c = channel / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    red, green, blue = (linear(channel) for channel in channels(hex_color))
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue


def text_on(hex_color):
    light = luminance(hex_color)
    return "#ffffff" if 1.05 / (light + 0.05) >= (light + 0.05) / (luminance(DARK_TEXT) + 0.05) else DARK_TEXT


def mix(color, base, amount):
    blend = [round(a * amount + b * (1 - amount)) for a, b in zip(channels(color), channels(base), strict=True)]
    return "#" + "".join(f"{part:02x}" for part in blend)


def palette(style):
    colors = dict(THEMES[style.theme])
    accent = style.accent or ACCENT
    colors.update(accent=accent, on_accent=text_on(accent), mark=mix(accent, colors["page"], 0.16))
    colors["tyres"] = dict(COMPOUNDS, HARD=HARD_ON_LIGHT if style.theme == "light" else COMPOUNDS["HARD"])
    return colors


def change(before, now):
    if before is None:
        return ""
    if before == now:
        return "–"
    return f"▲{before - now}" if before > now else f"▼{now - before}"


def svg_uri(figure):
    buffer = io.BytesIO()
    figure.savefig(buffer, format="svg", bbox_inches="tight", transparent=True)
    return "data:image/svg+xml;base64," + base64.b64encode(buffer.getvalue()).decode()


def plain_axes(axes, colors):
    for side in ("top", "right", "left"):
        axes.spines[side].set_visible(False)
    axes.spines["bottom"].set_color(colors["line"])
    axes.tick_params(colors=colors["ink"], labelsize=8, length=0)


class ReportService:
    def generate(self, event, now=None):
        now = now or timezone.now()
        content = self.render_pdf(self.render(event, now))
        with transaction.atomic():
            report = RaceReport.objects.select_for_update().filter(event=event).first() or RaceReport(event=event)
            if report.pdf_file:
                report.pdf_file.delete(save=False)
            report.status = RaceReport.Status.READY
            report.error = ""
            report.generated_at = now
            report.pdf_file.save("report.pdf", ContentFile(content), save=False)
            report.save()
        shutil.rmtree(self.styled_dir(event), ignore_errors=True)
        return report

    def fail(self, event, error, now=None):
        report, _ = RaceReport.objects.update_or_create(
            event=event,
            defaults={"status": RaceReport.Status.FAILED, "error": str(error), "generated_at": now or timezone.now()},
        )
        return report

    def styled(self, report, style):
        path = self.styled_dir(report.event) / f"{style.key(report.generated_at)}.pdf"
        if path.exists():
            return path
        content = self.render_pdf(self.render(report.event, timezone.now(), style))
        path.parent.mkdir(parents=True, exist_ok=True)
        handle, temporary = tempfile.mkstemp(dir=path.parent, suffix=".part")
        with os.fdopen(handle, "wb") as file:
            file.write(content)
        os.replace(temporary, path)
        return path

    @staticmethod
    def styled_dir(event):
        return Path(settings.REPORTS_ROOT) / "styled" / str(event.pk)

    @staticmethod
    def render_pdf(html):
        return HTML(string=html).write_pdf()

    def render(self, event, now, style=DEFAULT_STYLE):
        return render_to_string("reports/race_report.html", self.build_context(event, now, style))

    def build_context(self, event, now, style=DEFAULT_STYLE):
        race = event.sessions.filter(type=Session.Type.RACE).first()
        results = list(
            SessionResult.objects.filter(session=race).select_related("driver", "constructor") if race else []
        )
        if not results:
            raise ReportError(f"{event} has no race results yet.")
        results.sort(key=lambda result: (result.position is None, result.position or 0, result.pk))
        colors = palette(style)
        teams = {result.driver_id: result.constructor for result in results}

        def marked(driver):
            return driver.jolpica_id in style.drivers

        laps = [result for result in results if result.fastest_lap_ms]
        fastest = min(laps, key=lambda result: result.fastest_lap_ms, default=None)
        pole = next((result for result in results if result.grid == 1), None)
        rows = [self._row(result, fastest, marked(result.driver)) for result in results]

        drivers = list(DriverStanding.objects.filter(event=event).select_related("driver").order_by("position"))
        constructors = list(
            ConstructorStanding.objects.filter(event=event).select_related("constructor").order_by("position")
        )
        before = self._previous(event)
        driver_rows = [
            {
                "position": row.position,
                "change": change(before["drivers"].get(row.driver_id), row.position),
                "driver": row.driver,
                "team": teams.get(row.driver_id),
                "color": team_color(teams.get(row.driver_id)),
                "points": points(row.points),
                "value": row.points,
                "wins": row.wins,
                "marked": marked(row.driver),
            }
            for row in drivers
        ]
        team_rows = [
            {
                "position": row.position,
                "change": change(before["constructors"].get(row.constructor_id), row.position),
                "team": row.constructor,
                "color": team_color(row.constructor),
                "points": points(row.points),
                "value": row.points,
                "wins": row.wins,
                "marked": row.constructor.jolpica_id in style.teams,
            }
            for row in constructors
        ]
        race_day = race.start_time.date() if race and race.start_time else event.end_date
        classified = [result for result in results if result.position]
        return {
            "event": event,
            "c": colors,
            "dated": style.dated,
            "analysis": self.analysis(race, results, colors, style) if style.analytics else None,
            "race_day": long_date(race_day),
            "generated": f"{long_date(now)}, {now:%H:%M} UTC",
            "podium": [row for row in rows[:3] if row["position"] in ("1", "2", "3")],
            "stats": [
                {"label": "Winner", "value": self._name(classified[0].driver) if classified else "–"},
                {"label": "Pole", "value": self._name(pole.driver) if pole else "–"},
                {
                    "label": "Fastest lap",
                    "value": f"{self._name(fastest.driver)}, {lap_time(fastest.fastest_lap_ms)}" if fastest else "–",
                },
                {"label": "Classified", "value": f"{len(classified)} of {len(results)}"},
            ],
            "results": rows,
            "drivers": driver_rows,
            "constructors": team_rows,
            "gained_chart": self.gained_chart(results, colors, marked, bool(style.drivers)),
            "drivers_chart": self.points_chart(driver_rows, colors, lambda row: row["driver"].last_name),
            "teams_chart": self.points_chart(team_rows, colors, lambda row: row["team"].name),
        }

    def analysis(self, race, results, colors, style):
        if race is None or not Lap.objects.filter(session=race).exists():
            return None
        service = AnalyticsService()
        numbers = service.overview(race, None)["numbers"]
        drivers = [result.driver for result in results if result.driver.jolpica_id in style.drivers]
        if not drivers:
            drivers = [result.driver for result in results if result.position and result.position <= 3]
        stops = (
            PitStop.objects.filter(session=race, kind=PitStop.Kind.REGULAR, duration_s__isnull=False)
            .select_related("driver")
            .order_by("duration_s")[:FASTEST_STOPS]
        )
        teams = {result.driver_id: result.constructor for result in results}
        return {
            "tyres": [{"name": name.title(), "color": color} for name, color in colors["tyres"].items()],
            "numbers": [
                {"label": "Laps", "value": numbers["laps"] or "–"},
                {"label": "Pit stops", "value": numbers["pit_stops"]},
                {"label": "Safety cars", "value": numbers["safety_cars"] + numbers["virtual_safety_cars"]},
                {"label": "Red flags", "value": numbers["red_flags"]},
                {"label": "Retirements", "value": numbers["retirements"]},
            ],
            "strategy": self.strategy_chart(service.strategy(race)["drivers"], numbers["laps"], colors, style),
            "pace": self.pace_chart(service.race_pace(race, drivers[:PACE_DRIVERS]), colors),
            "stops": [
                {
                    "driver": stop.driver,
                    "color": team_color(teams.get(stop.driver_id)),
                    "lap": stop.lap,
                    "time": f"{stop.duration_s:.1f} s",
                }
                for stop in stops
            ],
        }

    def strategy_chart(self, rows, total, colors, style):
        rows = [row for row in rows if row["stints"]]
        if not rows:
            return None
        rows.sort(key=lambda row: (row["position"] is None, row["position"] or 0))
        figure = Figure(figsize=(7, 0.17 * len(rows) + 0.5))
        axes = figure.subplots()
        focus = any(row["driver"]["id"] in style.drivers for row in rows)
        ends = [stint["lap_end"] or stint["lap_start"] for row in rows for stint in row["stints"]]
        last = max([*ends, total or 0])
        for index, row in enumerate(rows):
            faded = focus and row["driver"]["id"] not in style.drivers
            for stint in row["stints"]:
                end = stint["lap_end"] or last
                axes.barh(
                    index,
                    end - stint["lap_start"] + 1,
                    left=stint["lap_start"] - 1,
                    color=colors["tyres"].get(stint["compound"], "#5a616e"),
                    edgecolor=colors["page"],
                    linewidth=0.8,
                    height=0.7,
                    alpha=FADED if faded else 1,
                )
        axes.set_yticks(range(len(rows)), [row["driver"]["code"] or row["driver"]["last_name"][:3] for row in rows])
        axes.invert_yaxis()
        axes.set_xlim(0, last)
        axes.set_xlabel("Lap", fontsize=7, color=colors["muted"])
        axes.grid(axis="x", color=colors["line"], linewidth=0.6)
        axes.set_axisbelow(True)
        plain_axes(axes, colors)
        axes.tick_params(labelsize=7)
        return svg_uri(figure)

    def pace_chart(self, pace, colors):
        lines = [line for line in pace["drivers"] if any(pace_time for pace_time in line["times"])]
        if not lines:
            return None
        figure = Figure(figsize=(4.8, 2.6))
        axes = figure.subplots()
        laps = pace["laps"]
        clean = [
            time
            for line in lines
            for number, time in zip(laps, line["times"], strict=True)
            if time and number not in line["pit_laps"] and number > 1
        ]
        limit = sorted(clean)[len(clean) // 2] * SLOW_LAP if clean else None
        seen = set()
        for line in lines:
            color = (line["constructor"] or {}).get("color") or FALLBACK
            points = [
                (number, time / 1000)
                for number, time in zip(laps, line["times"], strict=True)
                if time and number not in line["pit_laps"] and number > 1 and (limit is None or time <= limit)
            ]
            if not points:
                continue
            axes.plot(
                [number for number, _ in points],
                [seconds for _, seconds in points],
                color=color,
                linewidth=1.2,
                linestyle="--" if color in seen else "-",
                label=line["driver"]["code"] or line["driver"]["last_name"],
            )
            seen.add(color)
        for zone in pace["zones"]:
            if zone["from_lap"]:
                axes.axvspan(zone["from_lap"], zone["to_lap"] or zone["from_lap"], color=colors["line"], linewidth=0)
        axes.set_xlabel("Lap", fontsize=7, color=colors["muted"])
        axes.set_ylabel("Lap time, s", fontsize=7, color=colors["muted"])
        axes.grid(color=colors["line"], linewidth=0.6)
        axes.set_axisbelow(True)
        plain_axes(axes, colors)
        axes.spines["left"].set_visible(False)
        axes.tick_params(labelsize=7)
        legend = axes.legend(frameon=False, fontsize=7, ncols=len(lines), loc="lower left", bbox_to_anchor=(0, 1))
        for text in legend.get_texts():
            text.set_color(colors["ink"])
        return svg_uri(figure)

    def gained_chart(self, results, colors, marked, focus):
        rows = [result for result in results if result.position and result.grid]
        if not rows:
            return None
        figure = Figure(figsize=(7, 2.1))
        axes = figure.subplots()
        gained = [result.grid - result.position for result in rows]
        codes = [result.driver.code or result.driver.last_name[:3].upper() for result in rows]
        bars = axes.bar(
            codes, gained, color=[colors["accent"] if value > 0 else FALLBACK for value in gained], width=0.62
        )
        for bar, result in zip(bars, rows, strict=True):
            if focus and not marked(result.driver):
                bar.set_alpha(FADED)
        labels = [f"{value:+d}" if value else "0" for value in gained]
        axes.bar_label(bars, labels=labels, padding=2, fontsize=7, color=colors["ink"])
        axes.axhline(0, color=colors["ink"], linewidth=0.8)
        axes.yaxis.set_major_locator(MaxNLocator(integer=True))
        axes.margins(y=0.15)
        axes.grid(axis="y", color=colors["line"], linewidth=0.6)
        axes.set_axisbelow(True)
        plain_axes(axes, colors)
        axes.tick_params(axis="x", labelsize=7)
        return svg_uri(figure)

    def points_chart(self, rows, colors, label):
        if not rows:
            return None
        figure = Figure(figsize=(7, 0.2 * len(rows) + 0.35))
        axes = figure.subplots()
        values = [float(row["value"]) for row in rows]
        bars = axes.barh([label(row) for row in rows], values, color=[row["color"] for row in rows], height=0.66)
        if any(row["marked"] for row in rows):
            for bar, row in zip(bars, rows, strict=True):
                if not row["marked"]:
                    bar.set_alpha(FADED)
        axes.invert_yaxis()
        axes.bar_label(bars, labels=[row["points"] for row in rows], padding=4, fontsize=7, color=colors["ink"])
        axes.set_xticks([])
        plain_axes(axes, colors)
        axes.spines["bottom"].set_visible(False)
        axes.tick_params(axis="y", labelsize=7)
        return svg_uri(figure)

    @staticmethod
    def _previous(event):
        earlier = (
            Event.objects.filter(
                series=event.series, season=event.season, round__lt=event.round, driver_standings__isnull=False
            )
            .order_by("-round")
            .first()
        )
        if earlier is None:
            return {"drivers": {}, "constructors": {}}
        return {
            "drivers": dict(DriverStanding.objects.filter(event=earlier).values_list("driver_id", "position")),
            "constructors": dict(
                ConstructorStanding.objects.filter(event=earlier).values_list("constructor_id", "position")
            ),
        }

    @staticmethod
    def _name(driver):
        return f"{driver.first_name} {driver.last_name}"

    @staticmethod
    def _row(result, fastest, marked):
        return {
            "position": position_label(result),
            "driver": result.driver,
            "team": result.constructor,
            "color": team_color(result.constructor),
            "grid": "PL" if result.grid == 0 else result.grid or "",
            "laps": result.laps if result.laps is not None else "",
            "time": result.race_time or result.status,
            "points": points(result.points),
            "fastest": fastest is not None and result.pk == fastest.pk,
            "marked": marked,
        }
