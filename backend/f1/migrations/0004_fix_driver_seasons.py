from django.db import migrations


def fix_seasons(apps, schema_editor):
    DriverSeason = apps.get_model("f1", "DriverSeason")
    DriverStanding = apps.get_model("f1", "DriverStanding")
    for season in DriverSeason.objects.all():
        last = (
            DriverStanding.objects.filter(
                driver_id=season.driver_id, event__series__code="f1", event__season=season.season
            )
            .order_by("-event__round")
            .first()
        )
        if last is None:
            continue
        if (season.position, season.points, season.wins) != (last.position, last.points, last.wins):
            season.position, season.points, season.wins = last.position, last.points, last.wins
            season.save(update_fields=["position", "points", "wins"])


class Migration(migrations.Migration):

    dependencies = [
        ("f1", "0003_sync_telemetry_task"),
    ]

    operations = [
        migrations.RunPython(fix_seasons, migrations.RunPython.noop),
    ]
