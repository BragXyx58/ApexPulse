import django.db.models.deletion
import django.utils.timezone
from django.db import migrations, models

import reports.models


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        ("schedule", "0004_alter_syncrun_source"),
    ]

    operations = [
        migrations.CreateModel(
            name="RaceReport",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                (
                    "status",
                    models.CharField(choices=[("READY", "Ready"), ("FAILED", "Failed")], default="READY", max_length=8),
                ),
                (
                    "pdf_file",
                    models.FileField(
                        blank=True,
                        help_text="Private folder, not /media. Only the API gives it out.",
                        max_length=200,
                        storage=reports.models.ReportStorage(),
                        upload_to=reports.models.report_path,
                    ),
                ),
                ("generated_at", models.DateTimeField(default=django.utils.timezone.now)),
                ("error", models.TextField(blank=True)),
                (
                    "event",
                    models.OneToOneField(
                        on_delete=django.db.models.deletion.CASCADE, related_name="report", to="schedule.event"
                    ),
                ),
            ],
            options={
                "ordering": ["-event__start_date", "-id"],
            },
        ),
    ]
