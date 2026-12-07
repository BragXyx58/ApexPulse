from io import StringIO
from unittest import mock

from django.core.management import CommandError, call_command
from django.test import TestCase

from f1.tests.test_sync import mexico
from schedule.models import SyncRun


class ImportSeasonsTests(TestCase):
    def test_current_season_is_refused(self):
        with self.assertRaises(CommandError):
            call_command("import_f1_seasons", "2026", stdout=StringIO())

    @mock.patch("f1.management.commands.import_f1_seasons.F1ResultsSyncService")
    @mock.patch("f1.management.commands.import_f1_seasons.ScheduleSyncService")
    def test_each_round_is_synced(self, schedule, results):
        event = mexico()
        schedule.return_value.sync.return_value = SyncRun(status=SyncRun.Status.OK, created_count=1)
        results.return_value.sync_event.return_value = SyncRun(status=SyncRun.Status.OK)
        out = StringIO()
        with mock.patch("f1.management.commands.import_f1_seasons.timezone.now") as now:
            now.return_value.year = 2027
            call_command("import_f1_seasons", "2026", stdout=out)
        results.assert_called_once_with(history=True)
        results.return_value.sync_event.assert_called_once_with(event)
        self.assertIn("2026 r19 Mexico City Grand Prix: OK", out.getvalue())
