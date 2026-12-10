"""Test komendy migrate_media_to_s3 na danych w pamięci (bez dysku i sieci)."""

from io import StringIO
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django_tenants.test.cases import TenantTestCase

from apps.tenant.crm.models import Client
from apps.tenant.operations.models import ValuationRecord
from apps.tenant.properties.management.commands import migrate_media_to_s3 as cmd
from apps.tenant.properties.models import Property, PropertyGallery
from apps.tenant.properties.tests.fake_s3 import TEST_BUCKET, FakeS3Mixin

User = get_user_model()


class MigrateMediaTests(FakeS3Mixin, TenantTestCase):
    def setUp(self):
        super().setUp()
        self.user = User.objects.create_user(username="a", email="a@a.pl", password="x", role="admin")
        owner = Client.objects.create(first_name="J", last_name="K", agent=self.user)
        self.prop = Property.objects.create(
            owner=owner, agent=self.user, property_type="flat", transaction_type="sale",
            status="active", title="O", description="d", area=10, price=1, price_pln_calculated=1,
        )
        # "dysk": ścieżka względna -> bajty
        self.disk = {
            "properties/1/gallery/a.jpg": b"jpg",
            "properties/1/gallery/a_480.webp": b"w480",
            "valuations/%s/1/valuation_1.pdf" % self.tenant.schema_name: b"%PDF",
        }
        patcher = mock.patch.object(cmd.Command, "_read_local", lambda _self, rel: self.disk.get(rel))
        patcher.start()
        self.addCleanup(patcher.stop)

    def _run(self, **kwargs):
        out = StringIO()
        call_command(
            "migrate_media_to_s3", schema=self.tenant.schema_name, media_root="/nie-ma-takiego",
            stdout=out, **kwargs,
        )
        return out.getvalue()

    def _records(self):
        item = PropertyGallery.objects.create(
            property=self.prop, image_url="http://localhost:8000/media/properties/1/gallery/a.jpg",
            file_size=3, mime_type="image/jpeg", variants=[480, 960],
        )
        rec = ValuationRecord.objects.create(
            property=self.prop, job_status="succeeded", currency="PLN",
            pdf_url="valuations/%s/1/valuation_1.pdf" % self.tenant.schema_name,
        )
        return item, rec

    def test_dry_run_changes_nothing(self):
        item, rec = self._records()
        self._run(dry_run=True)
        item.refresh_from_db()
        rec.refresh_from_db()
        self.assertTrue(item.image_url.startswith("http://localhost:8000/media/"))
        self.assertFalse(rec.pdf_url.startswith("s3://"))
        self.assertEqual(self.s3.keys(), [])

    def test_moves_files_variants_and_rewrites_references(self):
        item, rec = self._records()
        schema = self.tenant.schema_name
        self._run()
        item.refresh_from_db()
        rec.refresh_from_db()
        self.assertEqual(item.image_url, f"s3://{TEST_BUCKET}/tenants/{schema}/properties/1/gallery/a.jpg")
        self.assertEqual(rec.pdf_url, f"s3://{TEST_BUCKET}/tenants/{schema}/valuations/1/valuation_1.pdf")
        # istniejący wariant skopiowany, brakujący (960) pominięty
        self.assertEqual(
            self.s3.keys(),
            [
                f"tenants/{schema}/properties/1/gallery/a.jpg",
                f"tenants/{schema}/properties/1/gallery/a_480.webp",
                f"tenants/{schema}/valuations/1/valuation_1.pdf",
            ],
        )
        # źródła na "dysku" zostają (bez --delete-source)
        self.assertEqual(len(self.disk), 3)

    def test_rerun_is_idempotent(self):
        item, _rec = self._records()
        self._run()
        out = self._run()
        self.assertIn("już w S3", out)
        item.refresh_from_db()
        self.assertTrue(item.image_url.startswith("s3://"))

    def test_missing_source_leaves_record_unchanged(self):
        item, _rec = self._records()
        self.disk.pop("properties/1/gallery/a.jpg")
        out = self._run()
        item.refresh_from_db()
        self.assertTrue(item.image_url.startswith("http://localhost:8000/media/"))
        self.assertIn("brak pliku źródłowego: 1", out)

    def test_external_urls_are_skipped(self):
        item = PropertyGallery.objects.create(
            property=self.prop, image_url="https://images.unsplash.com/x.jpg",
            file_size=1, mime_type="image/jpeg",
        )
        self._run()
        item.refresh_from_db()
        self.assertEqual(item.image_url, "https://images.unsplash.com/x.jpg")
        self.assertEqual(self.s3.keys(), [])
