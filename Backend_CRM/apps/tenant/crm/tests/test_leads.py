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


class LeadAssignmentAndDeleteTests(TenantTestCase):
    """Lead należy do opiekuna oferty; zrealizowany (skonwertowany) lead można usunąć."""

    def setUp(self):
        User = get_user_model()
        self.admin = User.objects.create_user(
            username="adm", email="adm@test.pl", password="x", role="admin"
        )
        self.agent = User.objects.create_user(
            username="ag1", email="ag1@test.pl", password="x", first_name="Anna", last_name="Nowak"
        )
        self.other = User.objects.create_user(username="ag2", email="ag2@test.pl", password="x")
        owner = Client.objects.create(first_name="Jan", last_name="K", agent=self.admin)
        self.prop = Property.objects.create(
            owner=owner, agent=self.agent, property_type="flat", transaction_type="sale",
            status="active", title="Oferta", description="d", area=10, price=1,
            price_pln_calculated=1,
        )

    def _lead(self, status="new"):
        from apps.tenant.crm.models import Lead

        return Lead.objects.create(property=self.prop, name="Ola", email="o@x.pl", status=status)

    def _call(self, method, user, lead, body=None):
        from apps.tenant.crm.lead_views import LeadDetailView, LeadListCreateView

        factory = APIRequestFactory()
        if method == "list":
            request = factory.get("/", body or {})
            force_authenticate(request, user=user)
            return LeadListCreateView.as_view()(request)
        request = getattr(factory, method)("/", body, format="json")
        force_authenticate(request, user=user)
        return LeadDetailView.as_view()(request, pk=lead.pk)

    def test_lead_shows_offer_agent_as_assignee(self):
        lead = self._lead()
        data = self._call("get", self.admin, lead).data
        self.assertEqual(data["agent"], self.agent.pk)
        self.assertEqual(data["agent_name"], "Anna Nowak")

    def test_list_filter_agent_me(self):
        self._lead()
        self.assertEqual(self._call("list", self.agent, None, {"agent": "me"}).data["count"], 1)
        self.assertEqual(self._call("list", self.other, None, {"agent": "me"}).data["count"], 0)

    def test_converted_lead_can_be_deleted_by_assignee(self):
        from apps.tenant.crm.models import Lead

        lead = self._lead("converted")
        self.assertEqual(self._call("delete", self.agent, lead).status_code, 204)
        self.assertFalse(Lead.objects.filter(pk=lead.pk).exists())

    def test_open_lead_cannot_be_deleted(self):
        lead = self._lead("new")
        self.assertEqual(self._call("delete", self.admin, lead).status_code, 400)

    def test_other_agent_cannot_change_or_delete(self):
        lead = self._lead("converted")
        self.assertEqual(self._call("delete", self.other, lead).status_code, 403)
        self.assertEqual(self._call("patch", self.other, lead, {"status": "lost"}).status_code, 403)
        self.assertEqual(self._call("delete", self.admin, lead).status_code, 204)
