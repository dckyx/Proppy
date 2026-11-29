"""Zdarzenia domenowe: audyt i powiadomienia reagują na zdarzenia, a błąd odbiornika nie psuje żądania."""

from django.contrib.auth import get_user_model
from django.dispatch import Signal
from django_tenants.test.cases import TenantTestCase

from apps.tenant.crm.models import Client, DeletionRequest, Lead
from apps.tenant.operations.notifications import handlers  # noqa: F401  (rejestracja odbiorników)
from apps.tenant.operations.notifications.events import (
    client_deletion_decided,
    emit,
    entity_changed,
    lead_created,
)
from apps.tenant.operations.models import AuditLog, Notification
from apps.tenant.properties.models import Property

User = get_user_model()


class DomainEventTests(TenantTestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="admin", email="admin@biuro.pl", password="x", role="admin"
        )
        self.agent = User.objects.create_user(
            username="agent", email="agent@biuro.pl", password="x"
        )

    def test_lead_created_notifies_admins(self):
        owner = Client.objects.create(first_name="Ola", last_name="W", agent=self.admin)
        prop = Property.objects.create(
            owner=owner, agent=self.agent, property_type="flat", transaction_type="sale",
            status="active", title="Oferta", description="d", area=10, price=1,
            price_pln_calculated=1,
        )
        lead = Lead.objects.create(property=prop, name="Jan", status="new")
        emit(lead_created, lead=lead, source="manual")
        note = Notification.objects.get(user=self.admin)
        self.assertEqual(note.type, "lead")
        self.assertIn("Jan", note.message)

    def test_entity_changed_writes_audit(self):
        client = Client.objects.create(first_name="Jan", last_name="K", agent=self.agent)
        emit(
            entity_changed,
            entity_type="Client",
            instance=client,
            old={"status": "lead"},
            new={"status": "active"},
            actor=self.admin,
        )
        row = AuditLog.objects.get(entity_type="Client", entity_id=client.pk)
        self.assertEqual(row.event_type, "update")
        self.assertEqual(row.new_value, {"status": "active"})

    def test_approved_deletion_is_audited_and_requester_notified(self):
        client = Client.objects.create(first_name="Jan", last_name="K", agent=self.agent)
        req = DeletionRequest.objects.create(
            kind="client", target_id=client.pk, target_label="Jan K", requested_by=self.agent
        )
        emit(
            client_deletion_decided,
            deletion_request=req,
            approved=True,
            client=client,
            actor=self.admin,
        )
        self.assertTrue(AuditLog.objects.filter(event_type="delete", entity_id=client.pk).exists())
        self.assertIn("zatwierdzone", Notification.objects.get(user=self.agent).title)

    def test_rejected_deletion_is_not_audited(self):
        client = Client.objects.create(first_name="Jan", last_name="K", agent=self.agent)
        req = DeletionRequest.objects.create(
            kind="client", target_id=client.pk, target_label="Jan K", requested_by=self.agent
        )
        emit(
            client_deletion_decided,
            deletion_request=req,
            approved=False,
            client=None,
            actor=self.admin,
        )
        self.assertFalse(AuditLog.objects.filter(event_type="delete").exists())
        self.assertIn("odrzucone", Notification.objects.get(user=self.agent).title)

    def test_failing_receiver_does_not_break_emit(self):
        signal = Signal()
        calls = []

        def broken(sender, **kwargs):
            raise RuntimeError("awaria odbiornika")

        def working(sender, **kwargs):
            calls.append(1)

        signal.connect(broken)
        signal.connect(working)
        with self.assertLogs("apps.tenant.operations.notifications.events", level="WARNING"):
            emit(signal)
        self.assertEqual(calls, [1])
