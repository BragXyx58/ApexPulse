from django.db.models import Max
from django.utils import timezone

from schedule.models import Session

from .models import DriverStanding, SessionResult


def latest_season():
    latest = SessionResult.objects.filter(session__event__series__code="f1").aggregate(
        season=Max("session__event__season")
    )["season"]
    return latest or timezone.now().year


def last_standing(model, season, **lookup):
    return (
        model.objects.filter(event__series__code="f1", event__season=season, **lookup)
        .select_related("event")
        .order_by("-event__round")
        .first()
    )


class DriverStatsService:
    def season_results(self, driver, season):
        return list(
            SessionResult.objects.filter(
                driver=driver, session__event__season=season, session__event__series__code="f1"
            ).select_related("session__event", "constructor")
        )

    def season_stats(self, driver, season, results=None):
        results = self.season_results(driver, season) if results is None else results
        races = [r for r in results if r.session.type == Session.Type.RACE]
        positions = [r.position for r in races if r.position]
        standing = last_standing(DriverStanding, season, driver=driver)
        return {
            "position": standing.position if standing else None,
            "points": standing.points if standing else 0,
            "wins": standing.wins if standing else 0,
            "podiums": sum(1 for p in positions if p <= 3),
            "poles": sum(1 for r in results if r.session.type == Session.Type.QUALIFYING and r.position == 1),
            "best_finish": min(positions, default=None),
            "races": len(races),
            "dnfs": sum(1 for r in races if r.position is None),
        }

    def points_progress(self, driver, season):
        standings = DriverStanding.objects.filter(
            driver=driver, event__series__code="f1", event__season=season
        ).select_related("event")
        progress = []
        total = 0
        for standing in standings.order_by("event__round"):
            progress.append(
                {
                    "round": standing.event.round,
                    "event": {"id": standing.event_id, "name": standing.event.name},
                    "points": standing.points - total,
                    "total": standing.points,
                    "position": standing.position,
                }
            )
            total = standing.points
        return progress

    def career(self, driver):
        return list(driver.seasons.order_by("-season"))
