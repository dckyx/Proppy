"""Zabezpieczenia: tylko właściciel biura rządzi adminami, usuwanie wymaga zatwierdzenia."""

from django.contrib.auth import get_user_model
from django_tenants.test.cases import TenantTestCase
from rest_framework.test import APIRequestFactory, force_authenticate

from apps.tenant.crm.client_views import (
    ClientDetailView,
    DeletionRequestDecisionView,
    DeletionRequestListView,
)
from apps.tenant.crm.models import Client, DeletionRequest
from apps.tenant.users.team_views import TeamInviteView, TeamUserDetailView
from apps.tenant.users.user_deletion import (
    _execute_user_deletion,
    deletion_blocked,
    resolve_offer_assignments,
)

User = get_user_model()
factory = APIRequestFactory()


def call(view, user, method, path="/", data=None, **kwargs):
    request = getattr(factory, method)(path, data or {}, format="json")
    force_authenticate(request, user=user)
    return view.as_view()(request, **kwargs)


class DeletionSafeguardTests(TenantTestCase):
    def setUp(self):
        mk = User.objects.create_user
        self.owner = mk(username="owner", email="owner@t.pl", password="x", role="admin",
                        is_owner=True, personal_email="owner.priv@t.pl")
        self.admin = mk(username="adm", email="adm@t.pl", password="x", role="admin",
                        personal_email="adm.priv@t.pl")
        self.agent = mk(username="agent", email="agent@t.pl", password="x", role="user")
        self.agent2 = mk(username="agent2", email="agent2@t.pl", password="x", role="user")

    # --- uprawnienia administratorów ---
    def test_nobody_invites_admin_in_crm(self):
        body = {"email": "n@t.pl", "personal_email": "n.p@t.pl", "role": "admin"}
        for who in (self.admin, self.owner):
            self.assertEqual(call(TeamInviteView, who, "post", data=body).status_code, 403)

    def test_admin_can_still_invite_agent(self):
        body = {"email": "a2@t.pl", "personal_email": "a2.p@t.pl", "role": "user"}
        self.assertEqual(call(TeamInviteView, self.admin, "post", data=body).status_code, 201)

    def test_nobody_changes_roles_in_crm(self):
        for who in (self.admin, self.owner):
            for target, role in ((self.agent, "admin"), (self.admin, "user"), (self.owner, "user")):
                if target.pk == who.pk and who is self.admin:
                    continue
                r = call(TeamUserDetailView, who, "patch", data={"role": role}, pk=target.pk)
                self.assertEqual(r.status_code, 403, (who.username, target.username, role))
        self.agent.refresh_from_db()
        self.assertEqual(self.agent.role, "user")

    def test_admin_cannot_deactivate_other_admins(self):
        r = call(TeamUserDetailView, self.admin, "patch", data={"is_active": False}, pk=self.owner.pk)
        self.assertEqual(r.status_code, 403)

    # --- usuwanie klientów ---
    def _client(self):
        return Client.objects.create(first_name="Jan", last_name="K", agent=self.agent)

    def test_agent_delete_creates_request_and_keeps_client(self):
        client = self._client()
        r = call(ClientDetailView, self.agent, "delete", pk=client.pk)
        self.assertEqual(r.status_code, 202)
        client.refresh_from_db()
        self.assertIsNone(client.deleted_at)
        self.assertEqual(DeletionRequest.objects.filter(kind="client", status="pending").count(), 1)
        # drugi raz nie dubluje
        call(ClientDetailView, self.agent, "delete", pk=client.pk)
        self.assertEqual(DeletionRequest.objects.filter(kind="client").count(), 1)

    def test_admin_approves_client_deletion(self):
        client = self._client()
        call(ClientDetailView, self.agent, "delete", pk=client.pk)
        req = DeletionRequest.objects.get(kind="client")
        # agent nie może zatwierdzić
        r = call(DeletionRequestDecisionView, self.agent, "post", pk=req.pk, decision="approve")
        self.assertEqual(r.status_code, 403)
        r = call(DeletionRequestDecisionView, self.admin, "post", pk=req.pk, decision="approve")
        self.assertEqual(r.status_code, 200)
        client.refresh_from_db()
        self.assertIsNotNone(client.deleted_at)

    def test_admin_rejects_client_deletion(self):
        client = self._client()
        call(ClientDetailView, self.agent, "delete", pk=client.pk)
        req = DeletionRequest.objects.get(kind="client")
        call(DeletionRequestDecisionView, self.admin, "post", pk=req.pk, decision="reject")
        client.refresh_from_db()
        self.assertIsNone(client.deleted_at)
        self.assertEqual(call(DeletionRequestListView, self.admin, "get").data["count"], 0)

    def test_admin_deletes_client_directly(self):
        client = self._client()
        self.assertEqual(call(ClientDetailView, self.admin, "delete", pk=client.pk).status_code, 204)

    # --- usuwanie kont: tylko superadmin platformy, bez maila ---
    def test_crm_cannot_delete_accounts(self):
        for who in (self.admin, self.owner):
            r = call(TeamUserDetailView, who, "delete", pk=self.agent.pk)
            self.assertEqual(r.status_code, 403)
        self.agent.refresh_from_db()
        self.assertIsNone(self.agent.deleted_at)

    def test_platform_deletion_rules_and_immediate_execution(self):
        self.assertEqual(deletion_blocked(self.owner).status_code, 403)
        self.assertIsNone(deletion_blocked(self.agent))
        # admin, ale jest inny aktywny admin -> można; jedyny admin (po usunięciu reszty) -> nie
        self.assertIsNone(deletion_blocked(self.admin))
        assignments, err = resolve_offer_assignments(self.agent, {})
        self.assertEqual((assignments, err), ({}, None))  # brak ofert: nic do przypisania
        _execute_user_deletion(None, self.agent, {})
        self.agent.refresh_from_db()
        self.assertIsNotNone(self.agent.deleted_at)
        self.assertFalse(self.agent.is_active)
