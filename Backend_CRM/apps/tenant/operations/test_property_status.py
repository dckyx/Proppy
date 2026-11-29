"""Zmiana statusu oferty: powrót ze sprzedanej na aktywną i blokada nielegalnych przejść."""

from django.contrib.auth import get_user_model
from django.contrib.gis.geos import Point
from django_tenants.test.cases import TenantTestCase
from rest_framework.test import APIRequestFactory, force_authenticate

from apps.tenant.crm.models import Client
from apps.tenant.properties.property_views import PropertyStatusView
from apps.tenant.properties.models import Property


class PropertyStatusTests(TenantTestCase):
    def setUp(self):
        self.admin = get_user_model().objects.create_user(
            username="admin", email="a@test.pl", password="x", role="admin"
        )
        owner = Client.objects.create(first_name="Jan", last_name="K", agent=self.admin)
        self.prop = Property.objects.create(
            owner=owner, agent=self.admin, property_type="flat",
            transaction_type="sale", status="sold", title="Mieszkanie",
            description="x", area=50, price=500000, price_pln_calculated=500000,
        )

    def _set(self, new_status):
        request = APIRequestFactory().post(
            f"/api/crm/properties/{self.prop.pk}/status/", {"status": new_status}, format="json"
        )
        force_authenticate(request, user=self.admin)
        return PropertyStatusView.as_view()(request, pk=self.prop.pk)

    def test_sold_can_return_to_active(self):
        response = self._set("active")
        self.assertEqual(response.status_code, 200)
        self.prop.refresh_from_db()
        self.assertEqual(self.prop.status, "active")

    def test_sold_still_cannot_jump_to_draft(self):
        response = self._set("draft")
        self.assertEqual(response.status_code, 400)
        self.prop.refresh_from_db()
        self.assertEqual(self.prop.status, "sold")


class DraftOfferTests(TenantTestCase):
    """Szkic oferty powstaje z minimum danych; aktywacja wymaga kompletu."""

    def setUp(self):
        self.admin = get_user_model().objects.create_user(
            username="admin", email="a@test.pl", password="x", role="admin"
        )
        owner = Client.objects.create(first_name="Jan", last_name="K", agent=self.admin)
        self.prop = Property.objects.create(
            owner=owner, agent=self.admin, property_type="flat",
            transaction_type="lease", status="draft", title="Działka do dzierżawy",
            description="", area=0, price=0, price_pln_calculated=0,
        )

    def _set(self, new_status):
        request = APIRequestFactory().post(
            f"/api/crm/properties/{self.prop.pk}/status/", {"status": new_status}, format="json"
        )
        force_authenticate(request, user=self.admin)
        return PropertyStatusView.as_view()(request, pk=self.prop.pk)

    def test_serializer_accepts_minimal_draft_and_lease(self):
        from apps.tenant.properties.property_serializers import (
            CrmPropertyWriteSerializer,
        )

        ser = CrmPropertyWriteSerializer(
            data={"property_type": "plot", "transaction_type": "lease", "title": "Działka"}
        )
        self.assertTrue(ser.is_valid(), ser.errors)

    def test_serializer_requires_full_data_outside_draft(self):
        from apps.tenant.properties.property_serializers import (
            CrmPropertyWriteSerializer,
        )

        ser = CrmPropertyWriteSerializer(
            data={
                "property_type": "flat", "transaction_type": "sale",
                "title": "Mieszkanie", "status": "active",
            }
        )
        self.assertFalse(ser.is_valid())
        self.assertEqual(set(ser.errors), {"description", "area", "price"})

    def test_incomplete_draft_cannot_be_activated(self):
        response = self._set("active")
        self.assertEqual(response.status_code, 400)
        self.assertIn("opis", response.data["missing"])
        self.assertIn("cena", response.data["missing"])
        self.prop.refresh_from_db()
        self.assertEqual(self.prop.status, "draft")

    def test_draft_can_still_be_archived(self):
        self.assertEqual(self._set("archived").status_code, 200)

    def test_complete_draft_can_be_activated(self):
        from apps.tenant.properties.models import PropertyLocation

        Property.objects.filter(pk=self.prop.pk).update(
            description="Opis", area=10, price=1000, price_pln_calculated=1000
        )
        PropertyLocation.objects.create(
            property_id=self.prop.pk, city="Warszawa", coordinates=Point(21.0, 52.2, srid=4326)
        )
        self.assertEqual(self._set("active").status_code, 200)


class GalleryMainFirstTests(TenantTestCase):
    """Zdjęcie główne jest zawsze pierwsze w galerii."""

    def setUp(self):
        from apps.tenant.properties.models import PropertyGallery

        self.admin = get_user_model().objects.create_user(
            username="admin2", email="a2@test.pl", password="x", role="admin"
        )
        owner = Client.objects.create(first_name="Jan", last_name="K", agent=self.admin)
        self.prop = Property.objects.create(
            owner=owner, agent=self.admin, property_type="flat", transaction_type="sale",
            status="active", title="Z galerią", description="d", area=10, price=1,
            price_pln_calculated=1,
        )
        self.ids = [
            PropertyGallery.objects.create(
                property=self.prop, image_url=f"x{i}.jpg", order_num=i, is_main=i == 0,
                file_size=1, mime_type="image/jpeg"
            ).pk
            for i in range(3)
        ]

    def _state(self):
        from apps.tenant.properties.models import PropertyGallery

        rows = PropertyGallery.objects.filter(property=self.prop).order_by("order_num")
        return [(r.pk, r.is_main) for r in rows]

    def test_reorder_makes_first_photo_main(self):
        from apps.tenant.properties.gallery_views import GalleryReorderView

        a, b, c = self.ids
        request = APIRequestFactory().post("/", {"order": [c, a, b]}, format="json")
        force_authenticate(request, user=self.admin)
        self.assertEqual(GalleryReorderView.as_view()(request, pk=self.prop.pk).status_code, 200)
        self.assertEqual(self._state(), [(c, True), (a, False), (b, False)])


class ManualLeadTests(TenantTestCase):
    """Lead wpisany ręcznie (np. telefon od klienta)."""

    def setUp(self):
        self.admin = get_user_model().objects.create_user(
            username="admin3", email="a3@test.pl", password="x", role="admin"
        )
        owner = Client.objects.create(first_name="Jan", last_name="K", agent=self.admin)
        self.prop = Property.objects.create(
            owner=owner, agent=self.admin, property_type="flat", transaction_type="sale",
            status="active", title="Oferta", description="d", area=10, price=1,
            price_pln_calculated=1,
        )

    def _post(self, body):
        from apps.tenant.crm.lead_views import LeadListCreateView

        request = APIRequestFactory().post("/", body, format="json")
        force_authenticate(request, user=self.admin)
        return LeadListCreateView.as_view()(request)

    def test_phone_lead_is_created_as_new_with_source(self):
        response = self._post({
            "property": self.prop.pk, "name": "Jan Telefon", "phone": "600100200",
            "source": "phone", "message": "Oddzwonić jutro",
        })
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["status"], "new")
        self.assertEqual(response.data["source"], "phone")

    def test_lead_needs_phone_or_email(self):
        response = self._post({"property": self.prop.pk, "name": "Bez kontaktu"})
        self.assertEqual(response.status_code, 400)

