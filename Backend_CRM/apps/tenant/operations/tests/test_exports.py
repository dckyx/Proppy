"""Testy eksportu ofert na portale: tylko administrator i tylko aktywne oferty."""

from django.contrib.auth import get_user_model
from django_tenants.test.cases import TenantTestCase
from rest_framework.test import APIRequestFactory, force_authenticate

from apps.tenant.crm.models import Client
from apps.tenant.operations.exports.views import PropertyExportsView
from apps.tenant.properties.models import Property

User = get_user_model()


class PortalExportTests(TenantTestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="admin", email="admin@biuro.pl", password="x", role="admin"
        )
        self.agent = User.objects.create_user(
            username="agent", email="agent@biuro.pl", password="x"
        )
        owner = Client.objects.create(first_name="Ola", last_name="W", agent=self.admin)
        self.active = self._property(owner, "active")
        self.draft = self._property(owner, "draft")
        self.factory = APIRequestFactory()

    def _property(self, owner, status):
        return Property.objects.create(
            owner=owner, agent=self.agent, property_type="flat",
            transaction_type="sale", status=status, title="Oferta",
            description="d", area=10, price=1, price_pln_calculated=1,
        )

    def _call(self, method, user, prop):
        request = getattr(self.factory, method)("/", {}, format="json")
        force_authenticate(request, user=user)
        return PropertyExportsView.as_view()(request, pk=prop.pk)

    def test_agent_cannot_use_exports(self):
        self.assertEqual(self._call("get", self.agent, self.active).status_code, 403)
        self.assertEqual(self._call("post", self.agent, self.active).status_code, 403)

    def test_admin_exports_active_property(self):
        res = self._call("post", self.admin, self.active)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["count"], 3)

    def test_admin_cannot_export_draft(self):
        self.assertEqual(self._call("post", self.admin, self.draft).status_code, 400)
