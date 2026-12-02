from django.db import models


class Driver(models.Model):
    jolpica_id = models.CharField(max_length=50, unique=True)
    number = models.PositiveSmallIntegerField(null=True, blank=True)
    code = models.CharField(max_length=3, blank=True)
    first_name = models.CharField(max_length=50)
    last_name = models.CharField(max_length=50)
    nationality = models.CharField(max_length=50, blank=True)
    date_of_birth = models.DateField(null=True, blank=True)
    headshot_url = models.URLField(max_length=300, blank=True)

    class Meta:
        ordering = ["last_name", "first_name"]

    def __str__(self):
        return f"{self.first_name} {self.last_name}"


class Constructor(models.Model):
    jolpica_id = models.CharField(max_length=50, unique=True)
    name = models.CharField(max_length=100)
    nationality = models.CharField(max_length=50, blank=True)
    color = models.CharField(max_length=7, blank=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class SessionResult(models.Model):
    session = models.ForeignKey("schedule.Session", on_delete=models.CASCADE, related_name="results")
    driver = models.ForeignKey(Driver, on_delete=models.CASCADE, related_name="results")
    constructor = models.ForeignKey(Constructor, on_delete=models.CASCADE, related_name="results")
    position = models.PositiveSmallIntegerField(null=True, blank=True, help_text="Empty if not classified.")
    position_text = models.CharField(max_length=4, blank=True)
    grid = models.PositiveSmallIntegerField(null=True, blank=True)
    laps = models.PositiveSmallIntegerField(null=True, blank=True)
    points = models.DecimalField(max_digits=5, decimal_places=1, default=0)
    status = models.CharField(max_length=30, blank=True)
    race_time = models.CharField(max_length=20, blank=True)
    fastest_lap_ms = models.PositiveIntegerField(null=True, blank=True)

    class Meta:
        ordering = ["session", models.F("position").asc(nulls_last=True), "id"]
        constraints = [
            models.UniqueConstraint(fields=["session", "driver"], name="unique_session_result"),
        ]

    def __str__(self):
        return f"{self.session}: {self.position_text or '-'} {self.driver}"


class DriverStanding(models.Model):
    event = models.ForeignKey("schedule.Event", on_delete=models.CASCADE, related_name="driver_standings")
    driver = models.ForeignKey(Driver, on_delete=models.CASCADE, related_name="standings")
    position = models.PositiveSmallIntegerField()
    points = models.DecimalField(max_digits=5, decimal_places=1, default=0)
    wins = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["event", "position"]
        constraints = [
            models.UniqueConstraint(fields=["event", "driver"], name="unique_driver_standing"),
        ]

    def __str__(self):
        return f"{self.event}: P{self.position} {self.driver}"


class ConstructorStanding(models.Model):
    event = models.ForeignKey("schedule.Event", on_delete=models.CASCADE, related_name="constructor_standings")
    constructor = models.ForeignKey(Constructor, on_delete=models.CASCADE, related_name="standings")
    position = models.PositiveSmallIntegerField()
    points = models.DecimalField(max_digits=5, decimal_places=1, default=0)
    wins = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["event", "position"]
        constraints = [
            models.UniqueConstraint(fields=["event", "constructor"], name="unique_constructor_standing"),
        ]

    def __str__(self):
        return f"{self.event}: P{self.position} {self.constructor}"


class DriverSeason(models.Model):
    driver = models.ForeignKey(Driver, on_delete=models.CASCADE, related_name="seasons")
    season = models.PositiveSmallIntegerField()
    team_name = models.CharField(max_length=100)
    position = models.PositiveSmallIntegerField(null=True, blank=True, help_text="1 = champion.")
    points = models.DecimalField(max_digits=5, decimal_places=1, default=0)
    wins = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["driver", "-season"]
        constraints = [
            models.UniqueConstraint(fields=["driver", "season"], name="unique_driver_season"),
        ]

    def __str__(self):
        return f"{self.driver} {self.season}"


class Lap(models.Model):
    session = models.ForeignKey("schedule.Session", on_delete=models.CASCADE, related_name="laps")
    driver = models.ForeignKey(Driver, on_delete=models.CASCADE, related_name="laps")
    lap_number = models.PositiveSmallIntegerField()
    lap_time_ms = models.PositiveIntegerField(null=True, blank=True)
    sector1_ms = models.PositiveIntegerField(null=True, blank=True)
    sector2_ms = models.PositiveIntegerField(null=True, blank=True)
    sector3_ms = models.PositiveIntegerField(null=True, blank=True)
    is_pit_out_lap = models.BooleanField(default=False)
    started_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["session", "driver", "lap_number"]
        constraints = [
            models.UniqueConstraint(fields=["session", "driver", "lap_number"], name="unique_lap"),
        ]

    def __str__(self):
        return f"{self.session}: {self.driver.code} lap {self.lap_number}"


class Stint(models.Model):
    class Compound(models.TextChoices):
        SOFT = "SOFT", "Soft"
        MEDIUM = "MEDIUM", "Medium"
        HARD = "HARD", "Hard"
        INTERMEDIATE = "INTERMEDIATE", "Intermediate"
        WET = "WET", "Wet"

    session = models.ForeignKey("schedule.Session", on_delete=models.CASCADE, related_name="stints")
    driver = models.ForeignKey(Driver, on_delete=models.CASCADE, related_name="stints")
    stint_number = models.PositiveSmallIntegerField()
    compound = models.CharField(max_length=12, choices=Compound.choices, blank=True)
    lap_start = models.PositiveSmallIntegerField()
    lap_end = models.PositiveSmallIntegerField(null=True, blank=True)
    tyre_age_at_start = models.PositiveSmallIntegerField(null=True, blank=True)

    class Meta:
        ordering = ["session", "driver", "stint_number"]
        constraints = [
            models.UniqueConstraint(fields=["session", "driver", "stint_number"], name="unique_stint"),
        ]

    def __str__(self):
        return f"{self.session}: {self.driver.code} stint {self.stint_number}"


class PitStop(models.Model):
    class Kind(models.TextChoices):
        REGULAR = "REGULAR", "Regular"
        RED_FLAG = "RED_FLAG", "Red flag"

    session = models.ForeignKey("schedule.Session", on_delete=models.CASCADE, related_name="pit_stops")
    driver = models.ForeignKey(Driver, on_delete=models.CASCADE, related_name="pit_stops")
    lap = models.PositiveSmallIntegerField()
    pit_in_at = models.DateTimeField(null=True, blank=True, help_text="Exit time minus pit duration.")
    pit_out_at = models.DateTimeField(null=True, blank=True)
    duration_s = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    kind = models.CharField(max_length=10, choices=Kind.choices, default=Kind.REGULAR)

    class Meta:
        ordering = ["session", "lap", "driver"]

    def __str__(self):
        return f"{self.session}: {self.driver.code} lap {self.lap}"


class SessionInterruption(models.Model):
    class Kind(models.TextChoices):
        RED_FLAG = "RED_FLAG", "Red flag"
        SAFETY_CAR = "SAFETY_CAR", "Safety car"
        VSC = "VSC", "Virtual safety car"

    session = models.ForeignKey("schedule.Session", on_delete=models.CASCADE, related_name="interruptions")
    kind = models.CharField(max_length=12, choices=Kind.choices)
    lap = models.PositiveSmallIntegerField(null=True, blank=True)
    started_at = models.DateTimeField()
    ended_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["session", "started_at"]

    def __str__(self):
        return f"{self.session}: {self.get_kind_display()} from {self.started_at:%H:%M:%S}"
