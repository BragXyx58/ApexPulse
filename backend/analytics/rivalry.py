from collections import Counter, defaultdict

from f1.models import ConstructorStanding, Driver, DriverStanding, SessionResult
from f1.serializers import ConstructorSerializer, DriverSerializer
from f1.stats import last_standing
from schedule.models import Session

SCORING = [Session.Type.RACE, Session.Type.SPRINT]
COMPARED = SCORING + [Session.Type.QUALIFYING]


class RivalryService:
    def compare_drivers(self, a, b, season):
        results = self._results(season).filter(driver__in=[a, b])
        sides = {a.pk: "a", b.pk: "b"}
        rows = [(sides[r.driver_id], r) for r in results]
        comparison = self._compare(rows)
        teams = {}
        for side, result in rows:
            teams[side] = result.constructor
        for index, (side, driver) in enumerate((("a", a), ("b", b))):
            standing = last_standing(DriverStanding, season, driver=driver)
            comparison[side] = {
                "driver": DriverSerializer(driver).data,
                "constructor": ConstructorSerializer(teams[side]).data if side in teams else None,
                "position": standing.position if standing else None,
                "points": comparison["head_to_head"]["points"][index],
            }
        return {"kind": "drivers", "season": season, **comparison}

    def compare_teams(self, a, b, season):
        results = self._results(season).filter(constructor__in=[a, b])
        sides = {a.pk: "a", b.pk: "b"}
        rows = [(sides[r.constructor_id], r) for r in results]
        comparison = self._compare(rows)
        for index, (side, team) in enumerate((("a", a), ("b", b))):
            standing = last_standing(ConstructorStanding, season, constructor=team)
            comparison[side] = {
                "constructor": ConstructorSerializer(team).data,
                "position": standing.position if standing else None,
                "points": comparison["head_to_head"]["points"][index],
            }
        return {"kind": "teams", "season": season, **comparison}

    def teammate_of(self, driver, season):
        results = self._results(season)
        latest = results.filter(driver=driver).order_by("-session__start_time").first()
        if latest is None:
            return None
        teammates = Counter(
            results.filter(constructor=latest.constructor).exclude(driver=driver).values_list("driver", flat=True)
        )
        if not teammates:
            return None
        return Driver.objects.get(pk=teammates.most_common(1)[0][0])

    def leader(self, season):
        standing = last_standing(DriverStanding, season, position=1)
        return standing.driver if standing else None

    @staticmethod
    def _results(season):
        return SessionResult.objects.filter(
            session__event__series__code="f1",
            session__event__season=season,
            session__event__is_cancelled=False,
            session__type__in=COMPARED,
        ).select_related("session__event", "driver", "constructor")

    @staticmethod
    def _compare(rows):
        rounds = {}
        points = defaultdict(lambda: {"a": 0, "b": 0})
        best = defaultdict(dict)
        wins = {"a": 0, "b": 0}
        for side, result in rows:
            event = result.session.event
            rounds[event.round] = event
            kind = result.session.type
            if kind in SCORING:
                points[event.round][side] += result.points
            if kind == Session.Type.RACE and result.position == 1:
                wins[side] += 1
            if kind in (Session.Type.RACE, Session.Type.QUALIFYING):
                slot = best[(event.round, kind)]
                rank = result.position or 999
                slot[side] = min(slot.get(side, rank), rank)

        ahead = {Session.Type.QUALIFYING: {"a": 0, "b": 0}, Session.Type.RACE: {"a": 0, "b": 0}}
        for (_, kind), slot in best.items():
            if len(slot) < 2 or slot["a"] == slot["b"] == 999:
                continue
            ahead[kind]["a" if slot["a"] < slot["b"] else "b"] += 1

        by_round = []
        total = 0
        for number in sorted(rounds):
            scored = points[number]
            gap = scored["a"] - scored["b"]
            total += gap
            event = rounds[number]
            by_round.append(
                {
                    "round": number,
                    "event": {"id": event.pk, "name": event.name},
                    "a": scored["a"],
                    "b": scored["b"],
                    "gap": gap,
                    "total": total,
                }
            )
        return {
            "rounds": {"from": min(rounds), "to": max(rounds)} if rounds else None,
            "head_to_head": {
                "points": [sum(p["a"] for p in points.values()), sum(p["b"] for p in points.values())],
                "wins": [wins["a"], wins["b"]],
                "qualifying": [ahead[Session.Type.QUALIFYING]["a"], ahead[Session.Type.QUALIFYING]["b"]],
                "finish": [ahead[Session.Type.RACE]["a"], ahead[Session.Type.RACE]["b"]],
            },
            "by_round": by_round,
        }
