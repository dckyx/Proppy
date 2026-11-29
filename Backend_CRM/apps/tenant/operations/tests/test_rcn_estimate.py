"""Wycena RCN: świeże transakcje i metraż wpływają na wynik (bez sieci i bazy)."""

import datetime as dt
import random

import pandas as pd
from django.test import SimpleTestCase

from apps.tenant.operations.valuation import rcn


def _frame(n=60, seed=1):
    random.seed(seed)
    rows = []
    for i in range(n):
        days = random.randint(0, 3 * 365)
        area = random.choice([28, 35, 42, 50, 58, 65, 80])
        base = 14000 - days * 3.5  # ceny rosną w czasie
        p = base * (area / 50) ** -0.15 * random.uniform(0.95, 1.05)
        rows.append({
            "cena": p * area, "metraz": area, "cena_m2": round(p, 2),
            "data": (dt.date.today() - dt.timedelta(days=days)).isoformat(),
            "pietro": "2", "adres": f"Test {i}", "id_dzialki": None, "pokoje": 2,
            "funkcja": "mieszkalna", "nier_rodzaj": None, "udzial": "1/1",
            "rynek": "wtórny", "north": 5000.0 + i, "east": 5000.0 + i,
        })
    return pd.DataFrame(rows)


class RcnEstimateTests(SimpleTestCase):
    def setUp(self):
        self._orig = rcn.enrich_addresses
        rcn.enrich_addresses = lambda df: df

    def tearDown(self):
        rcn.enrich_addresses = self._orig

    def _analyze(self, area):
        return rcn._analysis_from_frame(
            _frame(), "lokale", 150, target_area=area, x_north=5000, y_east=5000
        )

    def test_estimate_follows_recent_prices_not_plain_mean(self):
        a = self._analyze(50)
        raw_mean = float(_frame().cena_m2.mean())
        self.assertGreater(float(a.avg_m2), raw_mean * 1.1)
        self.assertGreater(a.trend_pct_year, 5)

    def test_smaller_flat_gets_higher_price_per_m2(self):
        self.assertGreater(float(self._analyze(30).avg_m2), float(self._analyze(80).avg_m2))

    def test_history_and_scatter_for_charts(self):
        a = self._analyze(50)
        self.assertGreaterEqual(len(a.price_history), 4)
        self.assertEqual(len(a.scatter), 60)

    def test_comparables_are_recent_first(self):
        a = self._analyze(50)
        newest = max(t.date for t in a.transactions)
        self.assertGreaterEqual(newest, (dt.date.today() - dt.timedelta(days=200)).isoformat())
