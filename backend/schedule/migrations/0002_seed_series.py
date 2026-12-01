from django.db import migrations

SERIES = [
    ("f1", "F1", "JOLPICA", "", "#e8392b"),
    ("wec", "WEC", "THESPORTSDB", "4413", "#0ea5e9"),
    ("motogp", "MotoGP", "THESPORTSDB", "4407", "#8b5cf6"),
    ("wsbk", "WSBK", "THESPORTSDB", "4454", "#f59e0b"),
    ("dtm", "DTM", "THESPORTSDB", "4438", "#64748b"),
    ("imsa", "IMSA", "THESPORTSDB", "4488", "#10b981"),
    ("indycar", "IndyCar", "THESPORTSDB", "4373", "#ec4899"),
    ("gtwc", "GTWC Europe", "THESPORTSDB", "4440", "#14b8a6"),
]


def seed_series(apps, schema_editor):
    Series = apps.get_model("schedule", "Series")
    for code, name, source, external_id, color in SERIES:
        Series.objects.update_or_create(
            code=code,
            defaults={"name": name, "source": source, "external_id": external_id, "color": color},
        )


def remove_series(apps, schema_editor):
    Series = apps.get_model("schedule", "Series")
    Series.objects.filter(code__in=[row[0] for row in SERIES]).delete()


class Migration(migrations.Migration):

    dependencies = [
        ("schedule", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(seed_series, remove_series),
    ]
