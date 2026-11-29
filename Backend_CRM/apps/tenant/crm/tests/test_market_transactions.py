"""Narzędzie „Ceny transakcyjne”: transakcje z RCN wokół punktu (Geoportal zamockowany)."""

from unittest import mock

import pandas as pd
from django.contrib.auth import get_user_model
from django_tenants.test.cases import TenantTestCase
from rest_framework.test import APIRequestFactory, force_authenticate

from apps.tenant.crm.market_views import MarketTransactionsView
from apps.tenant.operations.valuation import rcn


def _frame(rows):
    df = pd.DataFrame(rows)
    df["cena_m2"] = (df["cena"] / df["metraz"]).round(2)
    return df


# Warszawa, Centrum w układzie PL-1992 (north, east) — odpowiada punktowi 52.2297, 21.0122.
NORTH, EAST = 486_757.0, 637_382.0


def _row(date, price, area, **kw):
    base = dict(
        cena=price, metraz=area, data=date, pietro="3", adres="Warszawa ulica Testowa 1",
        id_dzialki=None, pokoje=2, funkcja="mieszkalna", nier_rodzaj=None, udzial="1/1",
        rynek="rynekWtorny", north=NORTH, east=EAST, dzialka=None,
    )
    base.update(kw)
    return base


class MarketTransactionsTests(TenantTestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username="agent", email="a@test.pl", password="x"
        )

    def _get(self, **params):
        query = {"lat": "52.2297", "lng": "21.0122", "type": "flat", "radius": "500", **params}
        request = APIRequestFactory().get("/", query)
        force_authenticate(request, user=self.user)
        return MarketTransactionsView.as_view()(request)

    def test_returns_newest_first_with_positions(self):
        df = _frame(
            [
                _row("2024-01-10", 500_000, 50),
                _row("2026-03-05", 600_000, 50, adres="Warszawa ulica Testowa 2"),
                _row("2025-06-01", 550_000, 50, adres="Warszawa ulica Testowa 3"),
            ]
        )
        with mock.patch.object(rcn, "fetch_rcn_analytical", return_value=df):
            response = self._get()
        self.assertEqual(response.status_code, 200)
        dates = [r["date"] for r in response.data["results"]]
        self.assertEqual(dates, sorted(dates, reverse=True))
        first = response.data["results"][0]
        self.assertEqual(first["floor"], "3")
        self.assertEqual(first["rooms"], 2)
        self.assertIsNotNone(first["position"])
        self.assertAlmostEqual(first["position"]["lat"], 52.2297, delta=0.05)

    def test_garage_and_symbolic_prices_are_dropped(self):
        df = _frame(
            [
                _row("2026-01-01", 600_000, 50),
                _row("2026-01-02", 30_000, 20, funkcja="garaz"),
                _row("2026-01-03", 100, 50),
            ]
        )
        with mock.patch.object(rcn, "fetch_rcn_analytical", return_value=df):
            response = self._get()
        self.assertEqual(response.data["count"], 1)

    def test_rejects_bad_input(self):
        self.assertEqual(self._get(lat="abc").status_code, 400)
        self.assertEqual(self._get(lat="10", lng="10").status_code, 400)
        self.assertEqual(self._get(type="garage").status_code, 400)

    def test_radius_is_clamped(self):
        with mock.patch.object(
            rcn, "fetch_rcn_analytical", return_value=_frame([_row("2026-01-01", 600_000, 50)])
        ) as fetch:
            response = self._get(radius="999999")
        self.assertEqual(response.data["radius_m"], 2000)
        self.assertEqual(fetch.call_args.args[0], "lokale")

    def test_geoportal_failure_returns_502(self):
        with mock.patch.object(rcn, "fetch_rcn_analytical", side_effect=RuntimeError("timeout")):
            with self.assertLogs("apps.tenant.crm.market_views", level="WARNING"):
                response = self._get()
        self.assertEqual(response.status_code, 502)

    def test_requires_login(self):
        request = APIRequestFactory().get("/", {"lat": "52.2", "lng": "21.0"})
        self.assertIn(MarketTransactionsView.as_view()(request).status_code, (401, 403))


class HouseTransactionsTests(TenantTestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username="agent2", email="a2@test.pl", password="x"
        )

    _get = MarketTransactionsTests._get

    def test_flats_sold_in_buildings_are_not_houses(self):
        df = _frame(
            [
                _row("2026-01-01", 900_000, 120, funkcja="mieszkalny",
                     nier_rodzaj="nieruchomoscGruntowaZabudowana"),
                # mieszkanie z powierzchnią całego bloku w warstwie „budynki”
                _row("2026-01-02", 500_000, 600, funkcja="mieszkalny",
                     nier_rodzaj="nieruchomoscLokalowa"),
            ]
        )
        with mock.patch.object(rcn, "fetch_rcn_analytical", return_value=df):
            response = self._get(type="house")
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["area"], 120.0)

    def test_houses_without_building_area_are_listed_with_plot_area(self):
        """Małe miejscowości: dom sprzedany z samą powierzchnią działki (bez ceny za m²)."""
        df = _frame(
            [
                _row("2026-02-01", 295_000, None, funkcja="mieszkalny", dzialka=525.0,
                     nier_rodzaj="nieruchomoscGruntowaZabudowana"),
                _row("2026-02-02", 260_000, None, funkcja="gospodarczy", dzialka=1784.0,
                     nier_rodzaj="nieruchomoscGruntowaZabudowana"),
                _row("2026-02-03", 43_000, None, funkcja="mieszkalny", dzialka=1279.0,
                     udzial="17/100", nier_rodzaj="nieruchomoscGruntowaZabudowana"),
            ]
        )
        with mock.patch.object(rcn, "fetch_rcn_analytical", return_value=df):
            response = self._get(type="house")
        self.assertEqual(response.data["count"], 1)
        row = response.data["results"][0]
        self.assertIsNone(row["area"])
        self.assertIsNone(row["price_m2"])
        self.assertEqual(row["plot_area"], 525.0)
        self.assertIsNone(response.data["median_m2"])


class AddressTests(MarketTransactionsTests):
    def test_missing_address_marker_becomes_none(self):
        df = _frame([_row("2026-01-01", 600_000, 50, adres="Brak")])
        with mock.patch.object(rcn, "fetch_rcn_analytical", return_value=df):
            response = self._get()
        self.assertIsNone(response.data["results"][0]["address"])
