from django.db import models


class AnalyticsResult(models.Model):
    class Kind(models.TextChoices):
        PACE = "PACE", "Pace"
        TELEMETRY = "TELEMETRY", "Telemetry"
        WEATHER = "WEATHER", "Weather"
        RACE_CONTROL = "RACE_CONTROL", "Race control"

    session = models.ForeignKey("schedule.Session", on_delete=models.CASCADE, related_name="analytics")
    kind = models.CharField(max_length=16, choices=Kind.choices)
    params_hash = models.CharField(max_length=40, help_text="SHA-1 of the params: drivers, lap.")
    params = models.JSONField(default=dict, blank=True)
    data = models.JSONField(default=dict, blank=True, help_text="Ready for Chart.js.")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["session", "kind", "params_hash"], name="unique_analytics_result"),
        ]

    def __str__(self):
        return f"{self.session}: {self.kind}"
