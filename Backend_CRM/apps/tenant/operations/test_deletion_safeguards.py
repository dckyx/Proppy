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


class CalendarTests(TenantTestCase):
    """Kalendarz: widok innych agentów (tylko odczyt) i subskrypcja .ics."""

    def setUp(self):
        from datetime import timedelta

        from django.utils import timezone

        from apps.tenant.crm.models import Appointment

        mk = User.objects.create_user
        self.admin = mk(username="cadm", email="cadm@t.pl", password="x", role="admin")
        self.a1 = mk(username="ca1", email="ca1@t.pl", password="x", role="user", first_name="Ala")
        self.a2 = mk(username="ca2", email="ca2@t.pl", password="x", role="user", first_name="Ola")
        start = timezone.now() + timedelta(days=1)
        self.appt1 = Appointment.objects.create(
            agent=self.a1, start_time=start, end_time=start + timedelta(hours=1),
            meeting_type="meeting", status="scheduled",
        )
        self.appt2 = Appointment.objects.create(
            agent=self.a2, start_time=start, end_time=start + timedelta(hours=1),
            meeting_type="call", status="scheduled",
        )

    def _list(self, user, agent=None):
        from apps.tenant.crm.calendar_views import AppointmentListCreateView

        path = "/" + (f"?agent={agent}" if agent else "")
        request = factory.get(path)
        force_authenticate(request, user=user)
        return AppointmentListCreateView.as_view()(request)

    def test_agent_can_view_other_agents_calendar(self):
        ids = {a["id"] for a in self._list(self.a1, agent=self.a2.pk).data["results"]}
        self.assertEqual(ids, {self.appt2.pk})

    def test_default_for_agent_is_own_and_admin_can_see_all(self):
        self.assertEqual({a["id"] for a in self._list(self.a1).data["results"]}, {self.appt1.pk})
        self.assertEqual(len(self._list(self.admin, agent="all").data["results"]), 2)
        # zwykły agent nie dostaje „all"
        self.assertEqual(len(self._list(self.a1, agent="all").data["results"]), 1)

    def test_agent_cannot_move_other_agents_appointment(self):
        from apps.tenant.crm.calendar_views import AppointmentDetailView

        request = factory.patch("/", {"start_time": "2030-01-01T10:00:00Z"}, format="json")
        force_authenticate(request, user=self.a1)
        self.assertEqual(AppointmentDetailView.as_view()(request, pk=self.appt2.pk).status_code, 404)

    def test_feed_url_is_secret_and_returns_only_own_events(self):
        from apps.tenant.crm.calendar_views import (
            CalendarFeedInfoView,
            CalendarFeedView,
        )

        request = factory.get("/")
        force_authenticate(request, user=self.a1)
        path = CalendarFeedInfoView.as_view()(request).data["path"]
        token = path.rsplit("/", 1)[1].removesuffix(".ics")
        self.assertGreater(len(token), 30)

        response = CalendarFeedView.as_view()(factory.get("/"), token=token)
        body = response.content.decode()
        self.assertEqual(response.status_code, 200)
        self.assertIn("BEGIN:VCALENDAR", body)
        self.assertIn(f"appointment-{self.appt1.pk}@", body)
        self.assertNotIn(f"appointment-{self.appt2.pk}@", body)
        self.assertEqual(CalendarFeedView.as_view()(factory.get("/"), token="zly" * 10).status_code, 404)

    def test_regenerating_token_invalidates_old_link(self):
        from apps.tenant.crm.calendar_views import (
            CalendarFeedInfoView,
            CalendarFeedView,
        )

        r = factory.get("/")
        force_authenticate(r, user=self.a1)
        old = CalendarFeedInfoView.as_view()(r).data["path"].rsplit("/", 1)[1].removesuffix(".ics")
        r = factory.post("/")
        force_authenticate(r, user=self.a1)
        CalendarFeedInfoView.as_view()(r)
        self.assertEqual(CalendarFeedView.as_view()(factory.get("/"), token=old).status_code, 404)


class CalendarWriteRulesTests(TenantTestCase):
    """Nikt nie zmienia cudzych terminów; agent nie widzi kalendarza właściciela."""

    def setUp(self):
        from datetime import timedelta

        from django.utils import timezone

        from apps.tenant.crm.models import Appointment, Task

        mk = User.objects.create_user
        self.owner = mk(username="wo", email="wo@t.pl", password="x", role="admin", is_owner=True)
        self.admin = mk(username="wa", email="wa@t.pl", password="x", role="admin")
        self.agent = mk(username="wg", email="wg@t.pl", password="x", role="user")
        start = timezone.now() + timedelta(days=1)
        end = start + timedelta(hours=1)
        self.owner_appt = Appointment.objects.create(
            agent=self.owner, start_time=start, end_time=end, meeting_type="call",
            status="scheduled", contact_name="X",
        )
        self.agent_appt = Appointment.objects.create(
            agent=self.agent, start_time=start, end_time=end, meeting_type="call",
            status="scheduled", contact_name="Y",
        )
        self.agent_task = Task.objects.create(agent=self.agent, title="t", due_date=start)

    def _call(self, view, user, method="patch", data=None, **kw):
        request = getattr(factory, method)("/", data, format="json") if data is not None else getattr(factory, method)("/")
        force_authenticate(request, user=user)
        return view.as_view()(request, **kw)

    def test_admin_and_owner_cannot_change_agents_appointment(self):
        from apps.tenant.crm.calendar_views import AppointmentDetailView

        for who in (self.admin, self.owner):
            r = self._call(AppointmentDetailView, who, data={"start_time": "2030-01-01T10:00:00Z"}, pk=self.agent_appt.pk)
            self.assertEqual(r.status_code, 404)
            r = self._call(AppointmentDetailView, who, method="delete", pk=self.agent_appt.pk)
            self.assertEqual(r.status_code, 404)

    def test_can_change_own_but_not_reassign(self):
        from apps.tenant.crm.calendar_views import AppointmentDetailView

        r = self._call(AppointmentDetailView, self.agent, data={"start_time": "2030-01-01T10:00:00Z", "end_time": "2030-01-01T11:00:00Z"}, pk=self.agent_appt.pk)
        self.assertEqual(r.status_code, 200)
        r = self._call(AppointmentDetailView, self.agent, data={"agent": self.admin.pk}, pk=self.agent_appt.pk)
        self.assertEqual(r.status_code, 403)

    def test_admin_cannot_change_agents_task_but_can_view(self):
        from apps.tenant.crm.task_views import TaskDetailView

        r = self._call(TaskDetailView, self.admin, data={"title": "x"}, pk=self.agent_task.pk)
        self.assertEqual(r.status_code, 404)
        self.assertEqual(self._call(TaskDetailView, self.admin, method="get", pk=self.agent_task.pk).status_code, 200)
        self.assertEqual(self._call(TaskDetailView, self.agent, data={"title": "x"}, pk=self.agent_task.pk).status_code, 200)

    def test_agent_cannot_view_owner_calendar_but_admin_can(self):
        from apps.tenant.crm.calendar_views import AppointmentListCreateView

        r = factory.get(f"/?agent={self.owner.pk}")
        force_authenticate(r, user=self.agent)
        self.assertEqual(AppointmentListCreateView.as_view()(r).data["results"], [])
        r = factory.get(f"/?agent={self.owner.pk}")
        force_authenticate(r, user=self.admin)
        self.assertEqual(len(AppointmentListCreateView.as_view()(r).data["results"]), 1)
