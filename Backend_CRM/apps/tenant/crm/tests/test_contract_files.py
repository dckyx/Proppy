"""Testy pliku umowy: dostęp, walidacja (PDF/JPG/PNG), S3 w pamięci, metadane i audyt."""

import datetime
import json
import zlib
from io import BytesIO

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django_tenants.test.cases import TenantTestCase
from PIL import Image
from rest_framework.test import APIRequestFactory, force_authenticate

from apps.tenant.crm.contract_views import ContractDetailView, ContractFileView
from apps.tenant.crm.models import AgencyContract, Client
from apps.tenant.operations.models import AuditLog
from apps.tenant.properties.tests.fake_s3 import TEST_BUCKET, FakeS3Mixin

User = get_user_model()

PDF = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog /OpenAction [3 0 R /Fit] >>\nendobj\n%%EOF\n"


def _png() -> bytes:
    buf = BytesIO()
    Image.new("RGB", (4, 4), "white").save(buf, "PNG")
    return buf.getvalue()


def _jpg() -> bytes:
    buf = BytesIO()
    Image.new("RGB", (4, 4), "white").save(buf, "JPEG")
    return buf.getvalue()


class ContractFileTests(FakeS3Mixin, TenantTestCase):
    def setUp(self):
        super().setUp()
        self.admin = User.objects.create_user(
            username="admin", email="admin@biuro.pl", password="x", role="admin",
            first_name="Anna", last_name="Admin",
        )
        self.agent = User.objects.create_user(
            username="agent", email="agent@biuro.pl", password="x",
            first_name="Adam", last_name="Agent",
        )
        self.other = User.objects.create_user(
            username="other", email="other@biuro.pl", password="x"
        )
        client = Client.objects.create(first_name="Jan", last_name="K", agent=self.agent)
        self.contract = AgencyContract.objects.create(
            agent=self.agent, client=client, contract_type="open", client_role="buyer",
            commission_type="percent", commission_value=2,
            start_date=datetime.date(2026, 1, 1), status="draft",
        )
        self.factory = APIRequestFactory()

    # --- pomocnicze ---

    def _call(self, method, user=None, *, upload=None, view=ContractFileView, pk=None):
        data = {"file": upload} if upload is not None else {}
        request = getattr(self.factory, method)(
            "/", data, format="multipart" if upload is not None else None
        )
        if user is not None:
            force_authenticate(request, user=user)
        return view.as_view()(request, pk=pk or self.contract.pk)

    def _upload(self, user, name="umowa.pdf", content=PDF, ctype="application/pdf"):
        return self._call("post", user, upload=SimpleUploadedFile(name, content, content_type=ctype))

    def _audit(self, event_type):
        return AuditLog.objects.filter(
            event_type=event_type, entity_type="Contract", entity_id=self.contract.pk
        )

    # --- dostęp ---

    def test_get_without_token_is_401(self):
        self._upload(self.agent)
        self.assertEqual(self._call("get").status_code, 401)
        self.assertEqual(self._audit("file_download").count(), 0)

    def test_agent_without_access_gets_404(self):
        self._upload(self.agent)
        self.assertEqual(self._call("get", self.other).status_code, 404)
        self.assertEqual(self._upload(self.other).status_code, 404)
        self.assertEqual(self._call("delete", self.other).status_code, 404)
        self.assertEqual(self._audit("file_download").count(), 0)

    def test_owner_agent_and_admin_download(self):
        self._upload(self.agent)
        for user in (self.agent, self.admin):
            response = self._call("get", user)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.content, PDF)
            self.assertEqual(response["Content-Type"], "application/pdf")
            self.assertEqual(response["X-Content-Type-Options"], "nosniff")
        self.assertEqual(self._audit("file_download").count(), 2)

    def test_download_without_file_is_404(self):
        self.assertEqual(self._call("get", self.admin).status_code, 404)

    # --- walidacja ---

    def test_rejects_forbidden_types_with_polish_message(self):
        cases = [
            ("umowa.docx", b"PK\x03\x04abc", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
            ("umowa.doc", b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1", "application/msword"),
            ("zdjecie.webp", b"RIFFxxxxWEBPdata", "image/webp"),
            ("anim.gif", b"GIF89a....", "image/gif"),
            ("virus.exe", b"MZ\x90\x00", "application/octet-stream"),
        ]
        for name, content, ctype in cases:
            response = self._upload(self.admin, name, content, ctype)
            self.assertEqual(response.status_code, 400, name)
            self.assertIn("Niedozwolone", response.data["detail"], name)
        self.assertEqual(self.s3.keys(), [])

    def test_rejects_wrong_mime_for_allowed_extension(self):
        response = self._upload(self.admin, "umowa.pdf", PDF, "application/zip")
        self.assertEqual(response.status_code, 400)
        self.assertIn("MIME", response.data["detail"])

    def test_rejects_fake_signature(self):
        response = self._upload(self.admin, "umowa.pdf", b"to nie jest pdf", "application/pdf")
        self.assertEqual(response.status_code, 400)
        self.assertIn("nie pasuje", response.data["detail"])
        response = self._upload(self.admin, "skan.png", b"<html>x</html>", "image/png")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.s3.keys(), [])

    @override_settings(MEDIA_CONTRACT_MAX_BYTES=50)
    def test_rejects_too_large_file(self):
        response = self._upload(self.admin, "umowa.pdf", PDF + b"x" * 100)
        self.assertEqual(response.status_code, 400)
        self.assertIn("za duży", response.data["detail"])

    def test_rejects_pdf_with_active_content(self):
        bad = [
            b"%PDF-1.4\n1 0 obj\n<< /S /JavaScript /JS (app.alert(1)) >>\nendobj\n",
            b"%PDF-1.4\n1 0 obj\n<< /S /Launch /F (cmd.exe) >>\nendobj\n",
            b"%PDF-1.4\n1 0 obj\n<< /Type /EmbeddedFile /Length 3 >>\nendobj\n",
            # nazwa zapisana z #xx, żeby ominąć prosty filtr
            b"%PDF-1.4\n1 0 obj\n<< /S /J#61vaScript >>\nendobj\n",
        ]
        for content in bad:
            response = self._upload(self.admin, content=content)
            self.assertEqual(response.status_code, 400, content)
            self.assertIn("aktywną treść", response.data["detail"])
        self.assertEqual(self.s3.keys(), [])

    def test_rejects_active_content_hidden_in_object_stream(self):
        inner = zlib.compress(b"5 0 << /S /JavaScript /JS (x) >>")
        content = (
            b"%PDF-1.5\n4 0 obj\n<< /Type /ObjStm /N 1 /First 4 /Filter /FlateDecode >>\nstream\n"
            + inner
            + b"\nendstream\nendobj\n%%EOF"
        )
        response = self._upload(self.admin, content=content)
        self.assertEqual(response.status_code, 400)

    def test_open_action_alone_and_binary_streams_are_not_false_positives(self):
        # /OpenAction z celem strony to zwykłe PDF-y z Worda, a w strumieniu mogą być dowolne bajty
        content = PDF.replace(b"%%EOF", b"") + b"stream\n/JS \n/Launch \nendstream\n%%EOF"
        response = self._upload(self.admin, content=content)
        self.assertEqual(response.status_code, 200, response.data)

    def test_accepts_pdf_jpg_png(self):
        for name, content, ctype in [
            ("a.pdf", PDF, "application/pdf"),
            ("b.jpg", _jpg(), "image/jpeg"),
            ("c.JPEG", _jpg(), "image/jpeg"),
            ("d.png", _png(), "image/png"),
        ]:
            response = self._upload(self.admin, name, content, ctype)
            self.assertEqual(response.status_code, 200, (name, response.data))
            self.contract.refresh_from_db()
            self.assertTrue(self.contract.file_url.startswith(f"s3://{TEST_BUCKET}/"))

    def test_other_kinds_keep_their_rules(self):
        from apps.tenant.properties.storage import validate_upload

        docx = SimpleUploadedFile(
            "oferta.docx", b"PK\x03\x04xx",
            content_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        )
        self.assertEqual(validate_upload(docx, kind="document")[1], ".docx")
        webp = SimpleUploadedFile("a.webp", b"RIFFxxxxWEBPdata", content_type="image/webp")
        self.assertEqual(validate_upload(webp, kind="document")[1], ".webp")

    # --- S3, odpowiedź API ---

    def test_object_lands_under_tenant_prefix_and_is_encrypted(self):
        self._upload(self.admin)
        self.contract.refresh_from_db()
        schema = self.tenant.schema_name
        prefix = f"s3://{TEST_BUCKET}/tenants/{schema}/contracts/{self.contract.pk}/"
        self.assertTrue(self.contract.file_url.startswith(prefix), self.contract.file_url)
        (key,) = self.s3.keys(f"tenants/{schema}/contracts/{self.contract.pk}/")
        self.assertEqual(self.s3.objects[(TEST_BUCKET, key)]["ServerSideEncryption"], "AES256")

    def test_api_exposes_only_download_path(self):
        response = self._upload(self.admin)
        data = response.data
        self.assertEqual(data["file_url"], f"/api/crm/download/contracts/{self.contract.pk}/file")
        self.assertNotIn("s3://", json.dumps(data, default=str))
        self.assertNotIn(TEST_BUCKET, json.dumps(data, default=str))
        detail = self._call("get", self.admin, view=ContractDetailView)
        self.assertEqual(detail.data["file_url"], data["file_url"])
        self.assertNotIn("s3://", json.dumps(detail.data, default=str))

    def test_s3_failure_returns_503_not_local_fallback(self):
        self.s3.fail_puts = True
        response = self._upload(self.admin)
        self.assertEqual(response.status_code, 503)
        self.contract.refresh_from_db()
        self.assertEqual(self.contract.file_name, "")

    # --- metadane ---

    def test_metadata_after_first_upload(self):
        response = self._upload(self.agent)
        self.contract.refresh_from_db()
        c = self.contract
        self.assertIsNotNone(c.file_uploaded_at)
        self.assertEqual(c.file_uploaded_by, self.agent)
        self.assertEqual(c.file_modified_at, c.file_uploaded_at)
        self.assertEqual(c.file_modified_by, self.agent)
        self.assertEqual(c.file_size, len(PDF))
        self.assertEqual(response.data["file_uploaded_by_name"], "Adam Agent")
        self.assertEqual(response.data["file_modified_by_name"], "Adam Agent")
        self.assertEqual(response.data["file_size"], len(PDF))
        self.assertIn("file_uploaded_at", response.data)

    def test_replace_keeps_uploader_and_updates_last_modification(self):
        self._upload(self.agent)
        self.contract.refresh_from_db()
        first_at = self.contract.file_uploaded_at
        old_url = self.contract.file_url

        response = self._upload(self.admin, "nowa.png", _png(), "image/png")
        self.assertEqual(response.status_code, 200)
        self.contract.refresh_from_db()
        c = self.contract
        self.assertEqual(c.file_uploaded_by, self.agent)
        self.assertEqual(c.file_uploaded_at, first_at)
        self.assertEqual(c.file_modified_by, self.admin)
        self.assertGreater(c.file_modified_at, first_at)
        self.assertEqual(response.data["file_modified_by_name"], "Anna Admin")
        self.assertEqual(response.data["file_uploaded_by_name"], "Adam Agent")
        # stary obiekt znika z S3, nowy jest pod innym kluczem
        self.assertNotEqual(c.file_url, old_url)
        self.assertEqual(len(self.s3.keys(f"tenants/{self.tenant.schema_name}/contracts/")), 1)

    def test_finished_or_cancelled_contract_file_is_frozen(self):
        """Po zakończeniu lub anulowaniu nie można podmienić ani usunąć pliku, ale można go pobrać."""
        self.assertEqual(self._upload(self.agent).status_code, 200)
        original = AgencyContract.objects.get(pk=self.contract.pk)
        for final in ("completed", "cancelled"):
            AgencyContract.objects.filter(pk=self.contract.pk).update(status=final)
            replaced = self._upload(self.agent, "nowa.png", _png(), "image/png")
            self.assertEqual(replaced.status_code, 409, final)
            self.assertIn("zakończona lub anulowana", replaced.data["detail"])
            self.assertEqual(self._call("delete", self.admin).status_code, 409, final)
            self.assertEqual(self._call("get", self.admin).status_code, 200, final)
            after = AgencyContract.objects.get(pk=self.contract.pk)
            self.assertEqual(after.file_name, original.file_name, final)
            self.assertEqual(after.file_url, original.file_url, final)
            self.assertEqual(after.file_modified_at, original.file_modified_at, final)
        self.assertFalse(self._audit("file_replace").exists())

    def test_file_can_be_replaced_while_contract_is_active(self):
        self.assertEqual(self._upload(self.agent).status_code, 200)
        AgencyContract.objects.filter(pk=self.contract.pk).update(status="active")
        self.assertEqual(self._upload(self.agent, "nowa.png", _png(), "image/png").status_code, 200)

    def test_delete_clears_metadata_and_object(self):
        self._upload(self.agent)
        response = self._call("delete", self.admin)
        self.assertEqual(response.status_code, 200)
        self.contract.refresh_from_db()
        c = self.contract
        for field in (
            "file_url", "file_name", "file_size", "file_uploaded_at", "file_uploaded_by",
            "file_modified_at", "file_modified_by",
        ):
            self.assertFalse(getattr(c, field), field)
        self.assertEqual(self.s3.keys(), [])
        self.assertIsNone(response.data["file_uploaded_at"])
        self.assertEqual(response.data["file_url"], "")

    # --- audyt ---

    def test_audit_trail(self):
        self._upload(self.agent)
        self._call("get", self.admin)
        self._upload(self.admin, "nowa.png", _png(), "image/png")
        self._call("delete", self.admin)

        events = list(
            AuditLog.objects.filter(entity_type="Contract", entity_id=self.contract.pk)
            .order_by("id")
            .values_list("event_type", "user__username")
        )
        self.assertEqual(
            events,
            [
                ("file_upload", "agent"),
                ("file_download", "admin"),
                ("file_replace", "admin"),
                ("file_delete", "admin"),
            ],
        )

    def test_audit_has_no_file_name_or_content(self):
        self._upload(self.agent, "Jan Kowalski PESEL 123.pdf")
        self._upload(self.admin, "inne nazwisko.png", _png(), "image/png")
        self._call("get", self.admin)
        self._call("delete", self.admin)
        blob = json.dumps(
            list(AuditLog.objects.values("old_value", "new_value")), default=str
        )
        self.assertNotIn("Kowalski", blob)
        self.assertNotIn("nazwisko", blob)
        self.assertNotIn("s3://", blob)
        replace = self._audit("file_replace").get()
        self.assertEqual(replace.old_value["ext"], ".pdf")
        self.assertEqual(replace.new_value["ext"], ".png")

    def test_rejected_upload_is_not_audited(self):
        self._upload(self.admin, "umowa.docx", b"PK\x03\x04", "application/octet-stream")
        self.assertEqual(AuditLog.objects.filter(entity_type="Contract").count(), 0)

    def test_deleting_contract_keeps_object_in_s3_and_audits_reference(self):
        self._upload(self.agent)
        pk = self.contract.pk
        stored = AgencyContract.objects.get(pk=pk).file_url
        keys_before = self.s3.keys()
        response = self._call("delete", self.admin, view=ContractDetailView)
        self.assertEqual(response.status_code, 204)
        self.assertFalse(AgencyContract.objects.filter(pk=pk).exists())
        self.assertEqual(self.s3.keys(), keys_before)
        self.assertEqual(len(keys_before), 1)
        log = AuditLog.objects.get(
            event_type="file_retained", entity_type="Contract", entity_id=pk
        )
        self.assertEqual(log.old_value["storage_ref"], stored)
        self.assertFalse(
            AuditLog.objects.filter(event_type="file_delete", entity_id=pk).exists()
        )
