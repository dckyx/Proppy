"""Wymagania klienta: kilka obszarów na mapie (punkt + promień) i matching po nich."""

from django.contrib.auth import get_user_model
from django.contrib.gis.geos import Point
from django_tenants.test.cases import TenantTestCase

from apps.tenant.crm.client_serializers import ClientRequirementSerializer
from apps.tenant.crm.matching import run_matching_for_client
from apps.tenant.crm.models import Client, ClientRequirement
from apps.tenant.properties.models import Property, PropertyLocation

# Białystok i Warszawa: dwa odległe obszary
BIALYSTOK = (53.1325, 23.1688)
WARSZAWA = (52.2297, 21.0122)
KRAKOW = (50.0647, 19.9450)


class RequirementAreasTests(TenantTestCase):
    def setUp(self):
        agent = get_user_model().objects.create_user(
            username="a", email="a@test.pl", password="x", role="admin"
        )
        self.client_row = Client.objects.create(
            first_name="Jan", last_name="K", is_buyer=True, agent=agent
        )
        owner = Client.objects.create(first_name="Ola", last_name="W", agent=agent)
        self.props = {}
        for name, (lat, lng) in {"bialystok": BIALYSTOK, "warszawa": WARSZAWA, "krakow": KRAKOW}.items():
            prop = Property.objects.create(
                owner=owner, agent=agent, property_type="flat", transaction_type="sale",
                status="active", title=name, description="d", area=50, price=500_000,
                price_pln_calculated=500_000,
            )
            PropertyLocation.objects.create(
                property=prop, city=name, coordinates=Point(lng, lat, srid=4326)
            )
            self.props[name] = prop

    def _save(self, data, instance=None):
        ser = ClientRequirementSerializer(instance, data=data, partial=instance is not None)
        ser.is_valid(raise_exception=True)
        return ser.save(client=self.client_row)

    def test_areas_are_validated_and_first_is_mirrored(self):
        req = self._save(
            {"areas": [
                {"lat": BIALYSTOK[0], "lng": BIALYSTOK[1], "radius_km": 12, "label": " Białystok "},
                {"lat": WARSZAWA[0], "lng": WARSZAWA[1], "radius_km": 5},
            ]}
        )
        self.assertEqual(len(req.areas), 2)
        self.assertEqual(req.areas[0]["label"], "Białystok")
        self.assertEqual(req.radius_km, 12)
        self.assertAlmostEqual(req.search_point.y, BIALYSTOK[0], places=3)

    def test_bad_areas_rejected(self):
        for bad in (
            [{"lat": 53, "lng": 23, "radius_km": 0}],
            [{"lat": 53, "lng": 23, "radius_km": 500}],
            [{"lat": 99, "lng": 23, "radius_km": 5}],
            [{"lat": 53}],
            [{"lat": 53, "lng": 23, "radius_km": 5}] * 11,
        ):
            ser = ClientRequirementSerializer(data={"areas": bad})
            self.assertFalse(ser.is_valid(), bad)

    def test_legacy_single_point_is_shown_as_area(self):
        req = ClientRequirement.objects.create(
            client=self.client_row,
            search_point=Point(BIALYSTOK[1], BIALYSTOK[0], srid=4326),
            radius_km=10,
        )
        data = ClientRequirementSerializer(req).data
        self.assertEqual(len(data["areas"]), 1)
        self.assertEqual(data["areas"][0]["radius_km"], 10)

    def test_matching_uses_any_of_the_areas(self):
        self._save(
            {"areas": [
                {"lat": BIALYSTOK[0], "lng": BIALYSTOK[1], "radius_km": 10},
                {"lat": WARSZAWA[0], "lng": WARSZAWA[1], "radius_km": 10},
            ]}
        )
        run_matching_for_client(self.client_row)
        matched = set(
            self.client_row.matches.values_list("property__title", flat=True)
        )
        self.assertEqual(matched, {"bialystok", "warszawa"})

    def test_clearing_areas_removes_the_limit(self):
        req = self._save({"areas": [{"lat": BIALYSTOK[0], "lng": BIALYSTOK[1], "radius_km": 10}]})
        req = self._save({"areas": []}, instance=req)
        self.assertIsNone(req.search_point)
        self.assertIsNone(req.radius_km)
