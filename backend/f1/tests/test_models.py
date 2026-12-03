from datetime import date
from decimal import Decimal

from django.db import IntegrityError
from django.test import TestCase

from f1.models import Constructor, Driver, SessionResult
from schedule.models import Event, Series, Session


class SessionResultTests(TestCase):
    def setUp(self):
        event = Event.objects.create(
            series=Series.objects.get(code="f1"),
            season=2026,
            round=20,
            name="Mexico City Grand Prix",
            start_date=date(2026, 10, 30),
            end_date=date(2026, 11, 1),
        )
        self.session = Session.objects.create(event=event, type=Session.Type.RACE, name="Race")
        self.team = Constructor.objects.create(jolpica_id="mclaren", name="McLaren", color="#ff8000")
        self.norris = Driver.objects.create(jolpica_id="norris", code="NOR", first_name="Lando", last_name="Norris")
        self.piastri = Driver.objects.create(
            jolpica_id="piastri", code="PIA", first_name="Oscar", last_name="Piastri"
        )

    def add(self, driver, position, **fields):
        return SessionResult.objects.create(
            session=self.session, driver=driver, constructor=self.team, position=position, **fields
        )

    def test_not_classified_goes_last(self):
        self.add(self.norris, None, position_text="R", status="Retired")
        self.add(self.piastri, 1, position_text="1", points=Decimal("25"))
        self.assertEqual([r.driver for r in self.session.results.all()], [self.piastri, self.norris])

    def test_one_result_per_driver(self):
        self.add(self.norris, 1)
        with self.assertRaises(IntegrityError):
            self.add(self.norris, 2)

    def test_driver_name(self):
        self.assertEqual(str(self.norris), "Lando Norris")
