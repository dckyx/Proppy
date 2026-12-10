"""Testy izolacji danych między biurami (schematami PostgreSQL).

Sprawdzają, że dane biura A nie są widoczne w kontekście biura B: na poziomie ORM,
surowego SQL (information_schema) oraz API CRM z tokenem JWT.
"""

import datetime
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection
from django_tenants.test.cases import TenantTestCase
from django_tenants.test.client import TenantClient
from django_tenants.utils import (
    get_tenant_domain_model,
    get_tenant_model,
    schema_context,
)

from apps.tenant.crm.models import AgencyContract, Client
from apps.tenant.operations.models import AuditLog, ValuationRecord
from apps.tenant.properties.models import Property, PropertyDocument, PropertyGallery
from apps.tenant.properties.tests.fake_s3 import TEST_BUCKET, FakeS3Mixin
from apps.tenant.users.tokens import tokens_for

SECOND_SCHEMA = "test_other"
SECOND_DOMAIN = "other.test.com"
PDF = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n"


def _table_in_schema(schema: str, table: str) -> bool:
    with connection.cursor() as cur:
        cur.execute(
            "SELECT 1 FROM information_schema.tables WHERE table_schema = %s AND table_name = %s",
            [schema, table],
        )
        return cur.fetchone() is not None


def _count_in_schema(schema: str, table: str) -> int:
    """Liczy wiersze zapytaniem z jawnie podanym schematem, z pominięciem search_path."""
    with connection.cursor() as cur:
        cur.execute(f'SELECT COUNT(*) FROM "{schema}"."{table}"')
        return cur.fetchone()[0]


class TenantIsolationTests(FakeS3Mixin, TenantTestCase):
    """Biuro A to tenant z TenantTestCase, biuro B to drugi schemat tworzony w setUpClass."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.tenant_a = cls.tenant
        connection.set_schema_to_public()  # tenanta można utworzyć tylko ze schematu publicznego
        cls.tenant_b = get_tenant_model()(schema_name=SECOND_SCHEMA, name="Biuro B")
        cls.tenant_b.save(verbosity=0)
        cls.domain_b = get_tenant_domain_model()(tenant=cls.tenant_b, domain=SECOND_DOMAIN)
        cls.domain_b.save()
        cls.add_host(SECOND_DOMAIN)
        connection.set_tenant(cls.tenant_a)

    @classmethod
    def tearDownClass(cls):
        connection.set_schema_to_public()
        cls.domain_b.delete()
        cls.tenant_b.delete(force_drop=True)
        cls.remove_host(SECOND_DOMAIN)
        super().tearDownClass()

    @staticmethod
    def add_host(host):
        from django.conf import settings

        if host not in settings.ALLOWED_HOSTS:
            settings.ALLOWED_HOSTS += [host]

    @staticmethod
    def remove_host(host):
        from django.conf import settings

        if host in settings.ALLOWED_HOSTS:
            settings.ALLOWED_HOSTS.remove(host)

    def setUp(self):
        super().setUp()  # FakeS3Mixin: S3 w pamięci
        connection.set_tenant(self.tenant_a)
        User = get_user_model()
        self.user_a = User.objects.create_user(
            username="adm_a", email="a@a.pl", password="x", role="admin"
        )
        self.client_a = Client.objects.create(first_name="Anna", last_name="Tajna")

    # --- poziom bazy danych ---

    def test_each_tenant_has_its_own_schema_with_crm_tables(self):
        """Tabela klientów istnieje w obu schematach biur, ale nie w schemacie publicznym."""
        self.assertTrue(_table_in_schema(self.tenant_a.schema_name, "crm_client"))
        self.assertTrue(_table_in_schema(self.tenant_b.schema_name, "crm_client"))
        self.assertFalse(_table_in_schema("public", "crm_client"))

    def test_row_exists_only_in_schema_of_its_office(self):
        """Wiersz biura A jest fizycznie tylko w schemacie A (zapytanie z jawnym schematem)."""
        self.assertEqual(_count_in_schema(self.tenant_a.schema_name, "crm_client"), 1)
        self.assertEqual(_count_in_schema(self.tenant_b.schema_name, "crm_client"), 0)

    # --- poziom ORM ---

    def test_orm_in_tenant_b_does_not_see_client_of_tenant_a(self):
        with schema_context(self.tenant_b.schema_name):
            self.assertEqual(Client.objects.count(), 0)
            self.assertFalse(Client.objects.filter(pk=self.client_a.pk).exists())
            self.assertEqual(get_user_model().objects.count(), 0)
        with schema_context(self.tenant_a.schema_name):
            self.assertEqual(Client.objects.count(), 1)

    def test_data_created_in_b_is_invisible_in_a(self):
        """Izolacja działa w obie strony: zapis w B nie pojawia się w A."""
        with schema_context(self.tenant_b.schema_name):
            Client.objects.create(first_name="Bartek", last_name="Inny")
            self.assertEqual(Client.objects.count(), 1)
        with schema_context(self.tenant_a.schema_name):
            self.assertEqual(
                list(Client.objects.values_list("first_name", flat=True)), ["Anna"]
            )

    # --- poziom API ---

    def _auth(self, user):
        return {"HTTP_AUTHORIZATION": f"Bearer {tokens_for(user).access_token}"}

    def test_api_lists_only_own_clients(self):
        with schema_context(self.tenant_b.schema_name):
            Client.objects.create(first_name="Bartek", last_name="Inny")
            user_b = get_user_model().objects.create_user(
                username="adm_b", email="b@b.pl", password="x", role="admin"
            )
            token_b = self._auth(user_b)

        resp_a = TenantClient(self.tenant_a).get("/api/crm/clients/", **self._auth(self.user_a))
        resp_b = TenantClient(self.tenant_b).get("/api/crm/clients/", **token_b)
        self.assertEqual(resp_a.status_code, 200)
        self.assertEqual(resp_b.status_code, 200)
        self.assertIn("Anna", resp_a.content.decode())
        self.assertNotIn("Bartek", resp_a.content.decode())
        self.assertIn("Bartek", resp_b.content.decode())
        self.assertNotIn("Anna", resp_b.content.decode())

    def test_api_of_b_returns_404_for_client_id_from_a(self):
        """Znajomość identyfikatora klienta z biura A nie daje dostępu do niego z biura B."""
        with schema_context(self.tenant_b.schema_name):
            user_b = get_user_model().objects.create_user(
                username="adm_b", email="b@b.pl", password="x", role="admin"
            )
            auth_b = self._auth(user_b)
        resp = TenantClient(self.tenant_b).get(
            f"/api/crm/clients/{self.client_a.pk}/", **auth_b
        )
        self.assertEqual(resp.status_code, 404)

    def test_token_of_office_a_is_rejected_by_office_b(self):
        """Token wystawiony użytkownikowi biura A nie uwierzytelnia w biurze B."""
        resp = TenantClient(self.tenant_b).get("/api/crm/clients/", **self._auth(self.user_a))
        self.assertIn(resp.status_code, (401, 403))
        self.assertNotIn("Anna", resp.content.decode())

    # --- ślad plikowy w bazie i w S3 ---

    def _seed_file_references(self):
        """Tworzy w biurze A po jednym rekordzie z odwołaniem do pliku w każdym modelu, który je przechowuje."""
        ref = f"s3://{TEST_BUCKET}/tenants/{self.tenant_a.schema_name}"
        self.user_a.photo_url = f"{ref}/avatars/a.jpg"
        self.user_a.save(update_fields=["photo_url"])
        self.property_a = Property.objects.create(
            owner=self.client_a, agent=self.user_a, property_type="flat",
            transaction_type="sale", status="active", title="Mieszkanie A",
            description="x", area=Decimal(50), price=Decimal(500000),
            price_pln_calculated=Decimal(500000),
        )
        PropertyGallery.objects.create(
            property=self.property_a, image_url=f"{ref}/gallery/a.jpg",
            watermark_url=f"{ref}/gallery/a_wm.jpg", file_size=1, mime_type="image/jpeg",
        )
        PropertyDocument.objects.create(
            property=self.property_a, file_name="wypis.pdf", file_url=f"{ref}/documents/a.pdf",
            category="other", file_size=1, mime_type="application/pdf",
        )
        ValuationRecord.objects.create(
            property=self.property_a, pdf_url=f"https://fake-s3.test/{TEST_BUCKET}/valuation-a.pdf"
        )
        self.contract_a = AgencyContract.objects.create(
            agent=self.user_a, client=self.client_a, contract_type="open",
            client_role="seller", commission_type="percent", commission_value=2,
            start_date=datetime.date(2026, 1, 1), status="draft",
            file_url=f"{ref}/contracts/a.pdf", file_name="umowa.pdf", file_size=10,
            file_uploaded_by=self.user_a, file_modified_by=self.user_a,
        )
        AuditLog.objects.create(
            user=self.user_a, event_type="file_upload", entity_type="Contract",
            entity_id=self.contract_a.pk, new_value={"file_size": 10},
        )

    def _user_b(self):
        with schema_context(self.tenant_b.schema_name):
            return get_user_model().objects.create_user(
                username="adm_b", email="b@b.pl", password="x", role="admin"
            )

    def test_file_references_are_not_visible_in_other_schema(self):
        """Odwołania do plików (umowy, galeria, dokumenty, zdjęcie, wycena, audyt) leżą tylko w schemacie biura A."""
        self._seed_file_references()
        models = (AgencyContract, PropertyGallery, PropertyDocument, ValuationRecord, Property, AuditLog)
        for model in models:
            table = model._meta.db_table
            with self.subTest(model=model.__name__):
                self.assertGreaterEqual(_count_in_schema(self.tenant_a.schema_name, table), 1)
                self.assertEqual(_count_in_schema(self.tenant_b.schema_name, table), 0)
                with schema_context(self.tenant_b.schema_name):
                    self.assertEqual(model.objects.count(), 0)
        with schema_context(self.tenant_b.schema_name):
            self.assertFalse(get_user_model().objects.exclude(photo_url=None).exclude(photo_url="").exists())
            self.assertFalse(
                get_user_model().objects.filter(photo_url__contains=self.tenant_a.schema_name).exists()
            )

    def test_api_of_b_does_not_expose_contracts_files_properties_or_audit_of_a(self):
        """API biura B nie zwraca umów, plików, ofert ani wpisów audytu biura A, także po znanym identyfikatorze."""
        self._seed_file_references()
        user_b = self._user_b()
        client_b = TenantClient(self.tenant_b)
        auth_b = self._auth(user_b)

        for path in ("/api/crm/contracts/", "/api/crm/properties/", "/api/crm/audit-logs/"):
            with self.subTest(path=path):
                resp = client_b.get(path, **auth_b)
                self.assertEqual(resp.status_code, 200)
                body = resp.content.decode()
                self.assertNotIn("Mieszkanie A", body)
                self.assertNotIn("Anna", body)
                self.assertNotIn(f"tenants/{self.tenant_a.schema_name}", body)
        audit = client_b.get("/api/crm/audit-logs/", **auth_b).json()
        items = audit["results"] if isinstance(audit, dict) and "results" in audit else audit
        self.assertFalse([i for i in items if i.get("entity_type") == "Contract"])

        for path in (
            f"/api/crm/contracts/{self.contract_a.pk}/",
            f"/api/crm/contracts/{self.contract_a.pk}/file/",
            f"/api/crm/properties/{self.property_a.pk}/",
        ):
            with self.subTest(path=path):
                self.assertEqual(client_b.get(path, **auth_b).status_code, 404)

    def test_contract_file_download_works_only_in_owning_office(self):
        """Wgrany plik umowy biura A pobiera się w A, a w B ten sam identyfikator daje 404 i nie zwraca treści."""
        pk = self.contract_id_a()
        client_a = TenantClient(self.tenant_a)
        upload = client_a.post(
            f"/api/crm/contracts/{pk}/file/",
            {"file": SimpleUploadedFile("umowa.pdf", PDF, content_type="application/pdf")},
            **self._auth(self.user_a),
        )
        self.assertEqual(upload.status_code, 200, upload.content)
        own = client_a.get(f"/api/crm/contracts/{pk}/file/", **self._auth(self.user_a))
        self.assertEqual(own.status_code, 200)
        self.assertEqual(own.content, PDF)

        other = TenantClient(self.tenant_b).get(
            f"/api/crm/contracts/{pk}/file/", **self._auth(self._user_b())
        )
        self.assertEqual(other.status_code, 404)
        self.assertNotEqual(other.content, PDF)

    def contract_id_a(self):
        contract = AgencyContract.objects.create(
            agent=self.user_a, client=self.client_a, contract_type="open",
            client_role="seller", commission_type="percent", commission_value=2,
            start_date=datetime.date(2026, 1, 1), status="draft",
        )
        return contract.pk

    def test_s3_keys_are_prefixed_with_schema_of_owning_office(self):
        """Pliki wgrane przez dwa biura trafiają pod osobne prefiksy tenants/{schemat}/ i nie nakładają się."""
        pk_a = self.contract_id_a()
        user_b = self._user_b()
        with schema_context(self.tenant_b.schema_name):
            client_b = Client.objects.create(first_name="Bartek", last_name="Inny")
            contract_b = AgencyContract.objects.create(
                agent=user_b, client=client_b, contract_type="open", client_role="seller",
                commission_type="percent", commission_value=2,
                start_date=datetime.date(2026, 1, 1), status="draft",
            )
        files = {"file": SimpleUploadedFile("umowa.pdf", PDF, content_type="application/pdf")}
        resp_a = TenantClient(self.tenant_a).post(
            f"/api/crm/contracts/{pk_a}/file/", files, **self._auth(self.user_a)
        )
        files_b = {"file": SimpleUploadedFile("umowa.pdf", PDF, content_type="application/pdf")}
        resp_b = TenantClient(self.tenant_b).post(
            f"/api/crm/contracts/{contract_b.pk}/file/", files_b, **self._auth(user_b)
        )
        self.assertEqual(resp_a.status_code, 200, resp_a.content)
        self.assertEqual(resp_b.status_code, 200, resp_b.content)

        prefix_a = f"tenants/{self.tenant_a.schema_name}/"
        prefix_b = f"tenants/{self.tenant_b.schema_name}/"
        self.assertEqual(len(self.s3.keys(prefix_a)), 1)
        self.assertEqual(len(self.s3.keys(prefix_b)), 1)
        self.assertEqual(len(self.s3.keys()), 2)
        with schema_context(self.tenant_a.schema_name):
            self.assertIn(f"/{prefix_a}", AgencyContract.objects.get(pk=pk_a).file_url)
        with schema_context(self.tenant_b.schema_name):
            self.assertIn(f"/{prefix_b}", AgencyContract.objects.get(pk=contract_b.pk).file_url)
