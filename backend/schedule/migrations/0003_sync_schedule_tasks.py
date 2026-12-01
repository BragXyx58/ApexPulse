import json

from django.db import migrations
from django.utils import timezone

TASKS = [
    ("f1", "F1", 0),
    ("wec", "WEC", 10),
    ("motogp", "MotoGP", 20),
    ("wsbk", "WSBK", 30),
    ("dtm", "DTM", 40),
    ("imsa", "IMSA", 50),
    ("indycar", "IndyCar", 60),
    ("gtwc", "GTWC Europe", 70),
]


def create_tasks(apps, schema_editor):
    CrontabSchedule = apps.get_model("django_celery_beat", "CrontabSchedule")
    PeriodicTask = apps.get_model("django_celery_beat", "PeriodicTask")
    PeriodicTasks = apps.get_model("django_celery_beat", "PeriodicTasks")

    for code, name, offset in TASKS:
        hour, minute = divmod(3 * 60 + offset, 60)
        crontab, _ = CrontabSchedule.objects.get_or_create(
            minute=str(minute),
            hour=str(hour),
            day_of_week="*",
            day_of_month="*",
            month_of_year="*",
            timezone="UTC",
        )
        PeriodicTask.objects.update_or_create(
            name=f"Sync schedule: {name}",
            defaults={
                "task": "schedule.tasks.sync_schedule",
                "crontab": crontab,
                "kwargs": json.dumps({"series_code": code}),
                "enabled": True,
            },
        )
    PeriodicTasks.objects.update_or_create(ident=1, defaults={"last_update": timezone.now()})


def remove_tasks(apps, schema_editor):
    PeriodicTask = apps.get_model("django_celery_beat", "PeriodicTask")
    PeriodicTask.objects.filter(name__in=[f"Sync schedule: {name}" for _, name, _ in TASKS]).delete()


class Migration(migrations.Migration):

    dependencies = [
        ("schedule", "0002_seed_series"),
        ("django_celery_beat", "0019_alter_periodictasks_options"),
    ]

    operations = [
        migrations.RunPython(create_tasks, remove_tasks),
    ]
