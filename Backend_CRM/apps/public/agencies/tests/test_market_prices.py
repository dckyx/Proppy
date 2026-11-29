from decimal import Decimal

from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from apps.public.agencies import market_prices as mp
from apps.public.agencies.models import MarketPrice

GOOD = (
    "miasto;rynek;rodzaj;rok;kwartal;cena_m2\n"
    "Warszawa;wtórny;transakcyjna;2025;3;16 800\n"
    "Warszawa;pierwotny;ofertowa;2025;3;17500,50\n"
)


class ParseCsvTests(SimpleTestCase):
    def test_valid(self):
        rows, errors = mp.parse_csv(GOOD)
        self.assertEqual(errors, [])
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0]["segment"], "secondary")
        self.assertEqual(rows[0]["avg_price_m2"], Decimal("16800"))
        self.assertEqual(rows[1]["avg_price_m2"], Decimal("17500.50"))

    def test_comma_delimiter_and_bom(self):
        rows, errors = mp.parse_csv("﻿miasto,rynek,rodzaj,rok,kwartal,cena_m2\nKraków,secondary,offer,2024,1,15000\n")
        self.assertEqual(errors, [])
        self.assertEqual(rows[0]["city"], "Kraków")

    def test_bad_header(self):
        _, errors = mp.parse_csv("a;b\n1;2\n")
        self.assertTrue(errors)

    def test_row_errors_block_import(self):
        text = "miasto;rynek;rodzaj;rok;kwartal;cena_m2\nX;wtorny;transakcyjna;2025;5;100000\nY;zly;transakcyjna;2025;1;9\n"
        rows, errors = mp.parse_csv(text)
        self.assertEqual(rows, [])
        self.assertEqual(len(errors), 2)

    def test_duplicate_rows(self):
        text = GOOD + "warszawa;wtorny;transakcyjna;2025;3;17000\n"
        _, errors = mp.parse_csv(text)
        self.assertTrue(any("duplikat" in e for e in errors))


class ImportTests(TestCase):
    def test_upsert(self):
        rows, _ = mp.parse_csv(GOOD)
        self.assertEqual(mp.import_rows(rows), (2, 0))
        rows[0]["avg_price_m2"] = Decimal("17000")
        self.assertEqual(mp.import_rows(rows), (0, 2))
        self.assertEqual(MarketPrice.objects.count(), 2)
        pts = mp.series("warszawa", "secondary", "transaction")
        self.assertEqual(pts, [{"year": 2025, "quarter": 3, "label": "2025 Q3", "value": 17000.0}])


class PlatformApiAuthTests(TestCase):
    def test_import_requires_platform_admin(self):
        r = APIClient().post("/api/platform/admin/market-prices/", {"csv": GOOD}, format="json")
        self.assertIn(r.status_code, (401, 403))
        self.assertEqual(MarketPrice.objects.count(), 0)
