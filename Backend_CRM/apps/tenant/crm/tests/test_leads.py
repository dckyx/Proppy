"""Leady wpisywane ręcznie."""

from django.contrib.auth import get_user_model
from django_tenants.test.cases import TenantTestCase
from rest_framework.test import APIRequestFactory, force_authenticate

from apps.tenant.crm.models import Client
from apps.tenant.properties.models import Property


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
