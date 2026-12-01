from datetime import timedelta
from datetime import timezone as dt_timezone

from django.conf import settings
from django.utils import timezone

from accounts.services import FavoritesService

from .models import Session

PAST_DAYS = 30
FUTURE_DAYS = 400


def escape(text):
    return (
        str(text)
        .replace("\\", "\\\\")
        .replace(";", "\\;")
        .replace(",", "\\,")
        .replace("\r\n", "\\n")
        .replace("\n", "\\n")
    )


def fold(line):
    data = line.encode("utf-8")
    if len(data) <= 75:
        return line
    parts, current = [], b""
    for char in line:
        encoded = char.encode("utf-8")
        limit = 75 if not parts else 74
        if len(current) + len(encoded) > limit:
            parts.append(current.decode("utf-8"))
            current = b""
        current += encoded
    parts.append(current.decode("utf-8"))
    return "\r\n ".join(parts)


def stamp(value):
    return value.astimezone(dt_timezone.utc).strftime("%Y%m%dT%H%M%SZ")


class IcsFeedService:
    def build_feed(self, user):
        now = timezone.now()
        lines = [
            "BEGIN:VCALENDAR",
            "VERSION:2.0",
            "PRODID:-//ApexPulse//Calendar//EN",
            "CALSCALE:GREGORIAN",
            "METHOD:PUBLISH",
            "X-WR-CALNAME:ApexPulse",
            "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
            "X-PUBLISHED-TTL:PT6H",
        ]
        for session in self._sessions_for(user):
            event = session.event
            location = ", ".join(filter(None, [event.circuit.name, event.circuit.country])) if event.circuit else ""
            lines += [
                "BEGIN:VEVENT",
                f"UID:session-{session.pk}@apexpulse",
                f"DTSTAMP:{stamp(now)}",
                f"LAST-MODIFIED:{stamp(session.updated_at)}",
                f"DTSTART:{stamp(session.start_time)}",
                f"SUMMARY:{escape(f'{event.series.name} · {event.name}: {session.name}')}",
                f"DESCRIPTION:{escape(f'{settings.FRONTEND_URL}/events/{event.pk}')}",
                f"URL:{settings.FRONTEND_URL}/events/{event.pk}",
            ]
            if location:
                lines.append(f"LOCATION:{escape(location)}")
            lines.append("STATUS:CANCELLED" if event.is_cancelled else "STATUS:CONFIRMED")
            lines += [
                "BEGIN:VALARM",
                "ACTION:DISPLAY",
                f"DESCRIPTION:{escape(session.name)}",
                "TRIGGER:-PT15M",
                "END:VALARM",
                "END:VEVENT",
            ]
        lines.append("END:VCALENDAR")
        return "\r\n".join(fold(line) for line in lines) + "\r\n"

    def _sessions_for(self, user):
        favorites = user.favorite_series.order_by("created_at", "id")[: FavoritesService.FREE_SERIES_LIMIT]
        series_ids = [favorite.series_id for favorite in favorites]
        now = timezone.now()
        return (
            Session.objects.filter(
                event__series_id__in=series_ids,
                event__series__is_active=True,
                start_time__gte=now - timedelta(days=PAST_DAYS),
                start_time__lte=now + timedelta(days=FUTURE_DAYS),
            )
            .select_related("event__series", "event__circuit")
            .order_by("start_time", "id")
        )
