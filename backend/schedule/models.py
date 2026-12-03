from django.db import models


class Series(models.Model):
    class Source(models.TextChoices):
        JOLPICA = "JOLPICA", "Jolpica"
        THESPORTSDB = "THESPORTSDB", "TheSportsDB"
        MANUAL = "MANUAL", "Manual"

    code = models.CharField(max_length=20, unique=True)
    name = models.CharField(max_length=100)
    source = models.CharField(max_length=12, choices=Source.choices)
    external_id = models.CharField(max_length=32, blank=True)
    color = models.CharField(max_length=7)
    is_active = models.BooleanField(default=True)
    logo_url = models.URLField(max_length=255, blank=True)

    class Meta:
        ordering = ["id"]
        verbose_name_plural = "series"

    def __str__(self):
        return self.name


class Circuit(models.Model):
    name = models.CharField(max_length=150)
    locality = models.CharField(max_length=100, blank=True)
    country = models.CharField(max_length=100, blank=True)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    jolpica_id = models.CharField(max_length=50, unique=True, null=True, blank=True)
    tsdb_venue_id = models.CharField(max_length=20, blank=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class Event(models.Model):
    series = models.ForeignKey(Series, on_delete=models.CASCADE, related_name="events")
    circuit = models.ForeignKey(
        Circuit, on_delete=models.SET_NULL, null=True, blank=True, related_name="events"
    )
    season = models.PositiveSmallIntegerField()
    round = models.PositiveSmallIntegerField()
    name = models.CharField(max_length=150)
    start_date = models.DateField()
    end_date = models.DateField()
    is_cancelled = models.BooleanField(default=False)
    external_id = models.CharField(max_length=32, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["start_date", "id"]
        indexes = [models.Index(fields=["series", "season"])]

    def __str__(self):
        return f"{self.series.name} {self.season}, {self.name}"


class Session(models.Model):
    class Type(models.TextChoices):
        FP1 = "FP1", "Practice 1"
        FP2 = "FP2", "Practice 2"
        FP3 = "FP3", "Practice 3"
        SPRINT_QUALI = "SPRINT_QUALI", "Sprint Qualifying"
        SPRINT = "SPRINT", "Sprint"
        QUALIFYING = "QUALIFYING", "Qualifying"
        RACE = "RACE", "Race"
        OTHER = "OTHER", "Other"

    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="sessions")
    type = models.CharField(max_length=12, choices=Type.choices)
    name = models.CharField(max_length=50)
    start_time = models.DateTimeField(null=True, blank=True, help_text="UTC. Leave empty if the time is not announced (TBA).")
    external_id = models.CharField(max_length=32, blank=True)
    openf1_session_key = models.IntegerField(unique=True, null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["start_time", "id"]

    def __str__(self):
        return f"{self.event.name}, {self.name}"

    @property
    def is_tba(self):
        return self.start_time is None


class SyncRun(models.Model):
    class Source(models.TextChoices):
        JOLPICA = "JOLPICA", "Jolpica"
        THESPORTSDB = "THESPORTSDB", "TheSportsDB"
        OPENF1 = "OPENF1", "OpenF1"
        MANUAL = "MANUAL", "Manual"

    class Status(models.TextChoices):
        OK = "OK", "OK"
        PARTIAL = "PARTIAL", "Partial"
        ERROR = "ERROR", "Error"

    source = models.CharField(max_length=12, choices=Source.choices)
    task = models.CharField(max_length=50)
    status = models.CharField(max_length=8, choices=Status.choices)
    http_status = models.PositiveSmallIntegerField(null=True, blank=True)
    created_count = models.PositiveIntegerField(default=0)
    updated_count = models.PositiveIntegerField(default=0)
    message = models.TextField(blank=True)
    started_at = models.DateTimeField()
    finished_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-started_at"]

    def __str__(self):
        return f"{self.task} {self.started_at:%Y-%m-%d %H:%M} {self.status}"
