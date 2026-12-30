import datetime as dt
import unittest

from import_hsl import active_services, seconds


class TimetableTests(unittest.TestCase):
    def test_exception_overrides_service_calendar(self):
        day = dt.date(2027, 1, 8)
        calendar = [
            dict(service_id="A", friday="1", start_date="20270108", end_date="20270109"),
            dict(service_id="B", friday="0", start_date="20270101", end_date="20270131"),
            dict(service_id="C", friday="1", start_date="20260101", end_date="20261231"),
        ]
        changes = [
            dict(service_id="A", date="20270108", exception_type="2"),
            dict(service_id="B", date="20270108", exception_type="1"),
            dict(service_id="C", date="20270107", exception_type="1"),
        ]
        self.assertEqual(active_services(calendar, changes, day), {"B"})

    def test_service_day_continues_after_midnight(self):
        self.assertEqual(seconds("25:01:30") - seconds("23:59:30"), 3720)


if __name__ == "__main__":
    unittest.main()
