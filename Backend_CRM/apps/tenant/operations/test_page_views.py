"""Licznik wyświetleń oferty (za zgodą analityczną) i filtr ?ids= dla ulubionych."""

from django.contrib.auth import get_user_model
from django_tenants.test.cases import TenantTestCase
from rest_framework.test import APIRequestFactory

from apps.tenant.crm.models import Client
from apps.tenant.properties.api_views import PropertyListPublicView, PropertyViewPublicView
from apps.tenant.properties.property_serializers import CrmPropertyDetailSerializer
from apps.tenant.properties.models import Property, PropertyView

factory = APIRequestFactory()
VID_A = "a" * 24
VID_B = "b" * 24


class PageViewTests(TenantTestCase):
    def setUp(self):
        agent = get_user_model().objects.create_user(
            username="pv", email="pv@t.pl", password="x", role="admin"
        )
        owner = Client.objects.create(first_name="J", last_name="K", agent=agent)

        def mk(title, status="active"):
            return Property.objects.create(
                owner=owner, agent=agent, property_type="flat", transaction_type="sale",
                status=status, title=title, description="d", area=10, price=1,
                price_pln_calculated=1,
            )

        self.p1, self.p2, self.p3 = mk("Jeden"), mk("Dwa"), mk("Trzy")
        self.draft = mk("Szkic", status="draft")

    def _view(self, prop, visitor, lookup=None):
        request = factory.post("/", {"visitor": visitor}, format="json")
        return PropertyViewPublicView.as_view()(request, lookup=lookup or str(prop.pk))

    def test_view_counts_once_per_visitor_per_day(self):
        self.assertEqual(self._view(self.p1, VID_A).status_code, 204)
        self._view(self.p1, VID_A)
        self._view(self.p1, VID_B)
        self.assertEqual(PropertyView.objects.filter(property=self.p1).count(), 2)

    def test_visitor_id_is_stored_hashed(self):
        self._view(self.p1, VID_A)
        stored = PropertyView.objects.get().visitor
        self.assertNotIn(VID_A, stored)
        self.assertEqual(len(stored), 64)

    def test_invalid_visitor_unknown_and_draft_offers_rejected(self):
        self.assertEqual(self._view(self.p1, "x").status_code, 400)
        self.assertEqual(self._view(self.p1, VID_A, lookup="999999").status_code, 404)
        self.assertEqual(self._view(self.draft, VID_A).status_code, 404)
        self.assertEqual(PropertyView.objects.count(), 0)


    def test_crm_detail_exposes_view_stats(self):
        self._view(self.p1, VID_A)
        self._view(self.p1, VID_B)
        views = CrmPropertyDetailSerializer(self.p1).data["views"]
        self.assertEqual(views, {"total": 2, "unique": 2, "last7": 2})

    def test_ids_filter_keeps_requested_order_and_only_public(self):
        ids = f"{self.p3.pk},{self.draft.pk},{self.p1.pk}"
        request = factory.get(f"/?ids={ids}")
        data = PropertyListPublicView.as_view()(request).data
        self.assertEqual([r["id"] for r in data["results"]], [self.p3.pk, self.p1.pk])
