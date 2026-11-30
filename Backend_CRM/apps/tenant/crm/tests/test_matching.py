"""Testy dopasowania klienta do ofert: miasto, typ, cena, metraż i rodzaj transakcji."""

from django.contrib.auth import get_user_model
from django.contrib.gis.geos import Point
from django_tenants.test.cases import TenantTestCase

from apps.tenant.crm.matching import run_matching_for_client
from apps.tenant.crm.models import Client, ClientRequirement
from apps.tenant.properties.models import Property, PropertyLocation


class MatchingTests(TenantTestCase):
    def setUp(self):
        self.agent = get_user_model().objects.create_user(
            username="a", email="a@test.pl", password="x", role="admin"
        )
        self.buyer = Client.objects.create(
            first_name="Jan", last_name="K", is_buyer=True, agent=self.agent
        )
        self.owner = Client.objects.create(first_name="Ola", last_name="W", agent=self.agent)

    def _prop(self, city, price=500_000, area=50, ptype="flat", tx="sale", status="active"):
        prop = Property.objects.create(
            owner=self.owner, agent=self.agent, property_type=ptype,
            transaction_type=tx, status=status, title=f"{city}-{ptype}-{tx}",
            description="d", area=area, price=price, price_pln_calculated=price,
        )
        PropertyLocation.objects.create(
            property=prop, city=city, coordinates=Point(21.0, 52.0, srid=4326)
        )
        return prop

    def _req(self, **kwargs):
        return ClientRequirement.objects.create(client=self.buyer, **kwargs)

    def _titles(self):
        return set(self.buyer.matches.values_list("property__title", flat=True))

    def test_only_offers_from_chosen_city(self):
        self._prop("Białystok")
        self._prop("Warszawa")
        self._req(locations=[{"city": "Białystok"}])
        run_matching_for_client(self.buyer)
        self.assertEqual(self._titles(), {"Białystok-flat-sale"})

    def test_rent_and_inactive_offers_are_ignored(self):
        self._prop("Białystok", tx="rent", price=3000)
        self._prop("Białystok", status="draft")
        self._req(locations=[{"city": "Białystok"}], max_price=600_000)
        run_matching_for_client(self.buyer)
        self.assertEqual(self._titles(), set())

    def test_property_type_is_respected(self):
        self._prop("Białystok", ptype="flat")
        self._prop("Białystok", ptype="house")
        self._req(locations=[{"city": "Białystok"}], property_type="house")
        run_matching_for_client(self.buyer)
        self.assertEqual(self._titles(), {"Białystok-house-sale"})

    def test_offer_far_above_budget_is_dropped_and_slightly_above_is_capped(self):
        self._prop("Białystok", price=900_000)
        near = self._prop("Białystok", price=560_000, area=51)
        self._req(locations=[{"city": "Białystok"}], max_price=500_000)
        run_matching_for_client(self.buyer)
        matches = list(self.buyer.matches.all())
        self.assertEqual([m.property_id for m in matches], [near.id])
        self.assertLessEqual(matches[0].match_score, 60)

    def test_better_fit_scores_higher(self):
        good = self._prop("Białystok", price=480_000, area=55)
        worse = self._prop("Białystok", price=525_000, area=44)
        self._req(
            locations=[{"city": "Białystok"}], property_type="flat",
            min_price=400_000, max_price=500_000, min_area=50, max_area=70,
        )
        run_matching_for_client(self.buyer)
        scores = {m.property_id: m.match_score for m in self.buyer.matches.all()}
        self.assertEqual(scores[good.id], 100)
        self.assertLess(scores[worse.id], scores[good.id])

    def test_empty_requirements_match_nothing(self):
        self._prop("Białystok")
        self._req()
        result = run_matching_for_client(self.buyer)
        self.assertEqual(result["match_ids"], [])
