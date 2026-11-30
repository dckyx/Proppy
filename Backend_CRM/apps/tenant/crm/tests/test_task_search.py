"""Testy listy zadań: szukanie tekstem oraz filtry po kliencie i ofercie."""

from datetime import timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone
from django_tenants.test.cases import TenantTestCase
from rest_framework.test import APIRequestFactory, force_authenticate

from apps.tenant.crm.task_views import TaskListCreateView
from apps.tenant.crm.models import Client, Task
from apps.tenant.properties.models import Property


class TaskSearchTests(TenantTestCase):
    def setUp(self):
        User = get_user_model()
        self.admin = User.objects.create_user(
            username="admin", email="a@test.pl", password="x", role="admin"
        )
        self.jan = Client.objects.create(
            first_name="Jan", last_name="Kowalski", agent=self.admin
        )
        self.anna = Client.objects.create(
            first_name="Anna", last_name="Nowak", agent=self.admin
        )
        self.flat = Property.objects.create(
            owner=self.jan, agent=self.admin, property_type="flat",
            transaction_type="sale", status="active", title="Mieszkanie Żoliborz",
            description="x", area=50, price=500000, price_pln_calculated=500000,
        )
        Task.objects.create(agent=self.admin, title="Zadzwonić", client=self.jan)
        Task.objects.create(agent=self.admin, title="Sesja zdjęciowa", property=self.flat)
        Task.objects.create(agent=self.admin, title="Umowa", client=self.anna,
                            description="podpisanie w biurze")
        Task.objects.create(agent=self.admin, title="Bez powiązań")

    def _titles(self, **params):
        request = APIRequestFactory().get("/api/crm/tasks/", params)
        force_authenticate(request, user=self.admin)
        response = TaskListCreateView.as_view()(request)
        self.assertEqual(response.status_code, 200)
        return sorted(t["title"] for t in response.data["results"])

    def test_filter_by_client(self):
        self.assertEqual(self._titles(client=self.jan.pk), ["Zadzwonić"])

    def test_filter_by_property(self):
        self.assertEqual(self._titles(property=self.flat.pk), ["Sesja zdjęciowa"])

    def test_search_client_name(self):
        self.assertEqual(self._titles(q="nowak"), ["Umowa"])
        self.assertEqual(self._titles(q="jan kowalski"), ["Zadzwonić"])

    def test_search_property_title_and_description(self):
        self.assertEqual(self._titles(q="żoliborz"), ["Sesja zdjęciowa"])
        self.assertEqual(self._titles(q="podpisanie"), ["Umowa"])

    def test_search_words_must_all_match(self):
        self.assertEqual(self._titles(q="jan nowak"), [])


    def test_due_range_for_calendar(self):
        now = timezone.now()
        Task.objects.filter(title="Zadzwonić").update(due_date=now + timedelta(days=1))
        Task.objects.filter(title="Umowa").update(due_date=now + timedelta(days=10))
        params = {
            "due_from": now.isoformat(),
            "due_to": (now + timedelta(days=3)).isoformat(),
        }
        # zadania bez terminu i poza zakresem są pomijane
        self.assertEqual(self._titles(**params), ["Zadzwonić"])
