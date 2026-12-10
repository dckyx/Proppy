"""Testy adresu zamieszkania klienta (cztery pola opcjonalne, tylko w API panelu)."""

import importlib

from django.apps import apps as django_apps
from django.contrib.auth import get_user_model
from django_tenants.test.cases import TenantTestCase
from rest_framework.test import APIRequestFactory, force_authenticate

from apps.tenant.crm.client_views import ClientDetailView, ClientListCreateView
from apps.tenant.crm.models import Client

ADDRESS_FIELDS = (
    "address_city",
    "address_postal_code",
    "address_street",
    "address_house_number",
)


class ClientAddressTests(TenantTestCase):
    def setUp(self):
        User = get_user_model()
        self.admin = User.objects.create_user(
            username="adm", email="adm@test.pl", password="x", role="admin"
        )
        self.other = User.objects.create_user(username="ag", email="ag@test.pl", password="x")

    def _create(self, body, user=None):
        request = APIRequestFactory().post("/", body, format="json")
        force_authenticate(request, user=user or self.admin)
        return ClientListCreateView.as_view()(request)

    def _patch(self, pk, body, user=None):
        request = APIRequestFactory().patch("/", body, format="json")
        force_authenticate(request, user=user or self.admin)
        return ClientDetailView.as_view()(request, pk=pk)

    def _get(self, pk, user=None):
        request = APIRequestFactory().get("/")
        force_authenticate(request, user=user or self.admin)
        return ClientDetailView.as_view()(request, pk=pk)

    def _list(self, user=None):
        request = APIRequestFactory().get("/")
        force_authenticate(request, user=user or self.admin)
        return ClientListCreateView.as_view()(request)

    def _base(self, **extra):
        return {"first_name": "Jan", "last_name": "Kowalski", "is_buyer": True, **extra}

    def _full(self):
        return {
            "address_city": "Białystok",
            "address_postal_code": "15-001",
            "address_street": "Lipowa",
            "address_house_number": "12A/4",
        }

    def test_create_with_address_and_read_back(self):
        response = self._create(self._base(**self._full()))
        self.assertEqual(response.status_code, 201, response.data)
        pk = response.data["id"]
        stored = Client.objects.get(pk=pk)
        detail = self._get(pk).data
        for name, expected in self._full().items():
            self.assertEqual(response.data[name], expected)
            self.assertEqual(detail[name], expected)
            self.assertEqual(getattr(stored, name), expected)

    def test_fields_present_in_list(self):
        self._create(self._base(**self._full()))
        rows = self._list().data
        rows = rows["results"] if isinstance(rows, dict) else rows
        self.assertEqual(rows[0]["address_city"], "Białystok")
        self.assertEqual(rows[0]["address_house_number"], "12A/4")

    def test_address_is_optional(self):
        response = self._create(self._base())
        self.assertEqual(response.status_code, 201, response.data)
        for name in ADDRESS_FIELDS:
            self.assertEqual(response.data[name], "")

    def test_partial_address_allowed(self):
        response = self._create(self._base(address_city="Warszawa"))
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["address_city"], "Warszawa")
        self.assertEqual(response.data["address_street"], "")

    def test_whitespace_is_trimmed(self):
        response = self._create(
            self._base(
                address_city="  Warszawa ",
                address_postal_code=" 00-001 ",
                address_street="  Marszałkowska  ",
                address_house_number=" 12A ",
            )
        )
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["address_city"], "Warszawa")
        self.assertEqual(response.data["address_postal_code"], "00-001")
        self.assertEqual(response.data["address_street"], "Marszałkowska")
        self.assertEqual(response.data["address_house_number"], "12A")

    def test_blank_values_allowed(self):
        response = self._create(self._base(**{name: "   " for name in ADDRESS_FIELDS}))
        self.assertEqual(response.status_code, 201, response.data)
        for name in ADDRESS_FIELDS:
            self.assertEqual(response.data[name], "")

    def test_length_limits(self):
        limits = {
            "address_city": 100,
            "address_postal_code": 10,
            "address_street": 150,
            "address_house_number": 20,
        }
        for name, limit in limits.items():
            with self.subTest(field=name):
                value = "x" * (limit + 1)
                response = self._create(self._base(**{name: value}))
                self.assertEqual(response.status_code, 400)
                self.assertIn(name, response.data)
        # na granicy limitu przechodzi
        response = self._create(
            self._base(address_street="s" * 150, address_house_number="1" * 20)
        )
        self.assertEqual(response.status_code, 201, response.data)

    def test_postal_code_without_dash_is_normalized(self):
        response = self._create(self._base(address_postal_code="00001"))
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["address_postal_code"], "00-001")

    def test_bad_postal_code_rejected(self):
        for bad in ("1234", "123456", "ab-cde", "00 001", "00-0011", "0-0001"):
            with self.subTest(code=bad):
                response = self._create(self._base(address_postal_code=bad))
                self.assertEqual(response.status_code, 400)
                self.assertIn("address_postal_code", response.data)
        self.assertIn("00-000", str(response.data["address_postal_code"][0]))

    def test_edit_and_clear_address(self):
        pk = self._create(self._base(**self._full())).data["id"]
        response = self._patch(
            pk, {"address_city": "Warszawa", "address_postal_code": "00001"}
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["address_city"], "Warszawa")
        self.assertEqual(response.data["address_postal_code"], "00-001")
        self.assertEqual(response.data["address_street"], "Lipowa")
        response = self._patch(pk, {name: "" for name in ADDRESS_FIELDS})
        self.assertEqual(response.status_code, 200, response.data)
        for name in ADDRESS_FIELDS:
            self.assertEqual(response.data[name], "")

    def test_non_assigned_agent_cannot_edit_but_can_read(self):
        client = Client.objects.create(
            first_name="A", last_name="B", agent=self.admin, address_street="Tajna"
        )
        self.assertEqual(self._get(client.pk, self.other).data["address_street"], "Tajna")
        response = self._patch(client.pk, {"address_street": "zmiana"}, self.other)
        self.assertEqual(response.status_code, 403)
        client.refresh_from_db()
        self.assertEqual(client.address_street, "Tajna")


class ClientAddressMigrationTests(TenantTestCase):
    """Funkcje migracji 0019 uruchomione na bieżących modelach (pole address
    udajemy atrybutem, bo w modelu już go nie ma)."""

    def setUp(self):
        self.migration = importlib.import_module(
            "apps.tenant.crm.migrations.0019_client_address_parts"
        )

    def test_old_address_moves_to_street_truncated(self):
        class FakeClients:
            def __init__(self, rows):
                self.rows = rows

            def exclude(self, **kw):
                return self

            def only(self, *a):
                return self.rows

            def filter(self, pk):
                rows = self.rows

                class U:
                    def update(self_inner, **kw):
                        for row in rows:
                            if row.pk == pk:
                                for k, v in kw.items():
                                    setattr(row, k, v)

                return U()

        class Row:
            def __init__(self, pk, address):
                self.pk, self.address, self.address_street = pk, address, ""

        rows = [Row(1, "ul. Lipowa 5/3, 15-001 Białystok"), Row(2, " " + "x" * 300)]
        fake_manager = FakeClients(rows)

        class FakeModel:
            objects = fake_manager

        class FakeApps:
            def get_model(self, app, name):
                return FakeModel

        self.migration.address_to_street(FakeApps(), None)
        self.assertEqual(rows[0].address_street, "ul. Lipowa 5/3, 15-001 Białystok")
        self.assertEqual(rows[1].address_street, "x" * 150)

    def test_migration_state_matches_models(self):
        model = django_apps.get_model("crm", "Client")
        names = {f.name for f in model._meta.get_fields()}
        self.assertNotIn("address", names)
        for name in ADDRESS_FIELDS:
            self.assertIn(name, names)
