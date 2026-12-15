import os

from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.db import models
from django.utils import timezone
from django.utils.deconstruct import deconstructible
from django.utils.text import slugify


def pdf_url(event_id):
    return f"/reports/{event_id}/pdf/"


def report_path(report, filename):
    event = report.event
    return f"{event.season}/r{event.round:02d}-{event.pk}.pdf"


@deconstructible
class ReportStorage(FileSystemStorage):
    @property
    def base_location(self):
        return settings.REPORTS_ROOT

    @property
    def location(self):
        return os.path.abspath(self.base_location)


class RaceReport(models.Model):
    class Status(models.TextChoices):
        READY = "READY", "Ready"
        FAILED = "FAILED", "Failed"

    event = models.OneToOneField("schedule.Event", on_delete=models.CASCADE, related_name="report")
    status = models.CharField(max_length=8, choices=Status.choices, default=Status.READY)
    pdf_file = models.FileField(
        upload_to=report_path,
        storage=ReportStorage(),
        max_length=200,
        blank=True,
        help_text="Private folder, not /media. Only the API gives it out.",
    )
    generated_at = models.DateTimeField(default=timezone.now)
    error = models.TextField(blank=True)

    class Meta:
        ordering = ["-event__start_date", "-id"]

    def __str__(self):
        return f"{self.event} report"

    @property
    def filename(self):
        event = self.event
        return f"apexpulse-{event.season}-r{event.round:02d}-{slugify(event.name)}.pdf"

    @property
    def size(self):
        try:
            return self.pdf_file.size if self.pdf_file else 0
        except OSError:
            return 0
