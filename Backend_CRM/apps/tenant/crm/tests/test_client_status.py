"""Testy statusu klienta: obowiązująca umowa zmienia "lead" na "active"."""

from datetime import timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone
from django_tenants.test.cases import TenantTestCase

from apps.tenant.crm.client_serializers import ClientListSerializer
from apps.tenant.crm.client_status import sync_client_status
from apps.tenant.crm.models import AgencyContract, Client


class ClientStatusTests(TenantTestCase):
    def setUp(self):
        self.agent = get_user_model().objects.create_user(
            username="a", email="a@test.pl", password="x", role="admin"
        )
        self.client_row = Client.objects.create(
            first_name="Jan", last_name="K", is_buyer=True, agent=self.agent, status="lead"
        )

    def _contract(self, status="active", end_date=None):
        return AgencyContract.objects.create(
            agent=self.agent, client=self.client_row, contract_type="exclusive",
            client_role="buyer", commission_type="percent", commission_value=2,
            start_date=timezone.localdate() - timedelta(days=30), end_date=end_date,
            status=status,
        )

    def test_active_contract_turns_lead_into_active_client(self):
        self._contract()
        self.assertTrue(sync_client_status(self.client_row))
        self.client_row.refresh_from_db()
        self.assertEqual(self.client_row.status, "active")

    def test_draft_or_expired_contract_keeps_lead(self):
        self._contract(status="draft")
        self._contract(end_date=timezone.localdate() - timedelta(days=1))
        self.assertFalse(sync_client_status(self.client_row))
        self.client_row.refresh_from_db()
        self.assertEqual(self.client_row.status, "lead")

    def test_cannot_set_lead_while_contract_in_force(self):
        self._contract()
        ser = ClientListSerializer(self.client_row, data={"status": "lead"}, partial=True)
        self.assertFalse(ser.is_valid())
        self.assertIn("status", ser.errors)

    def test_lead_allowed_without_contract(self):
        ser = ClientListSerializer(self.client_row, data={"status": "lead"}, partial=True)
        self.assertTrue(ser.is_valid(), ser.errors)
