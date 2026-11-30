"""Testy kalendarza: widoczność terminów, eksport i zasady zapisu."""

from django.contrib.auth import get_user_model
from django_tenants.test.cases import TenantTestCase
from rest_framework.test import APIRequestFactory, force_authenticate


User = get_user_model()
factory = APIRequestFactory()


def call(view, user, method, path="/", data=None, **kwargs):
    request = getattr(factory, method)(path, data or {}, format="json")
    force_authenticate(request, user=user)
    return view.as_view()(request, **kwargs)


class CalendarTests(TenantTestCase):
    """Testy kalendarza: widok innych agentów (tylko odczyt) i subskrypcja .ics."""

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
        # zwykły agent nie może podać "all"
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
    """Test sprawdza, że nikt nie zmienia cudzych terminów, a agent nie widzi kalendarza właściciela."""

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
