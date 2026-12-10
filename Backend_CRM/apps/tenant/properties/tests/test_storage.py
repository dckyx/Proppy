"""Testy magazynu plików: tylko S3 (bez dysku), fail fast, adresy dla przeglądarki."""

import os
from unittest import mock

from django.core.exceptions import ImproperlyConfigured
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase, TestCase

from apps.tenant.properties import storage
from apps.tenant.properties.tests.fake_s3 import TEST_BUCKET, FakeS3Mixin

PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00"
    b"\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\xff\xff?\x00\x05\xfe\x02\xfe\xdc\xccY\xe7\x00\x00"
    b"\x00\x00IEND\xaeB`\x82"
)


class NoS3Config(SimpleTestCase):
    """Bez konfiguracji S3 nie ma cichego zapisu na dysk."""

    def setUp(self):
        patcher = mock.patch.dict(
            os.environ, {"AWS_STORAGE_BUCKET_NAME": ""}
        )
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_startup_check_fails_with_polish_message(self):
        with self.assertRaises(ImproperlyConfigured) as ctx:
            storage.validate_storage_config()
        self.assertIn("AWS_STORAGE_BUCKET_NAME", str(ctx.exception))
        self.assertIn("obowiązkowe", str(ctx.exception))

    def test_first_write_raises_not_configured(self):
        with self.assertRaises(storage.StorageNotConfigured):
            storage.put_object("tenants/x/a.pdf", b"x", "application/pdf")

    def test_no_local_helpers_left(self):
        for name in ("_media_root", "_local_path", "_public_base"):
            self.assertFalse(hasattr(storage, name), name)


class StorageConfigChecks(SimpleTestCase):
    def test_keys_must_come_in_pair(self):
        env = {
            "AWS_STORAGE_BUCKET_NAME": "b",
            "AWS_S3_REGION_NAME": "eu-central-1",
            "AWS_ACCESS_KEY_ID": "k",
            "AWS_SECRET_ACCESS_KEY": "",
        }
        with mock.patch.dict(os.environ, env):
            problems = storage.storage_config_problems()
        self.assertTrue(any("AWS_ACCESS_KEY_ID" in p for p in problems))

    def test_aws_requires_region(self):
        env = {
            "AWS_STORAGE_BUCKET_NAME": "b",
            "AWS_S3_REGION_NAME": "",
            "AWS_REGION": "",
        }
        with mock.patch.dict(os.environ, env):
            self.assertTrue(any("REGION" in p for p in storage.storage_config_problems()))

    def test_complete_config_is_ok(self):
        env = {
            "AWS_STORAGE_BUCKET_NAME": "b",
            "AWS_S3_REGION_NAME": "eu-central-1",
        }
        with mock.patch.dict(os.environ, env):
            self.assertEqual(storage.storage_config_problems(), [])


class StorageWithFakeS3(FakeS3Mixin, TestCase):
    def test_save_upload_gallery_writes_original_variants_to_s3_only(self):
        upload = SimpleUploadedFile("a.png", PNG, content_type="image/png")
        saved = storage.save_upload(None, upload, folder="properties/1/gallery", kind="gallery")
        self.assertTrue(saved["url"].startswith(f"s3://{TEST_BUCKET}/tenants/"))
        self.assertIn((TEST_BUCKET, saved["key"]), self.s3.objects)
        # warianty WebP leżą obok oryginału
        for width in saved["variants"]:
            self.assertIn((TEST_BUCKET, storage.variant_ref(saved["key"], width)), self.s3.objects)

    def test_write_download_delete_roundtrip(self):
        ref = storage.put_object("tenants/t/x/a.pdf", b"%PDF-1.4", "application/pdf")
        self.assertEqual(ref, f"s3://{TEST_BUCKET}/tenants/t/x/a.pdf")
        self.assertEqual(storage.download_stored(ref), b"%PDF-1.4")
        self.assertTrue(storage.delete_stored(ref))
        self.assertIsNone(storage.download_stored(ref))

    def test_legacy_local_reference_is_not_read_from_disk(self):
        self.assertIsNone(storage.download_stored("/media/properties/1/a.jpg"))
        self.assertFalse(storage.write_stored("/media/properties/1/a.jpg", b"x", "image/jpeg"))
        self.assertEqual(storage.resolve_media_url("/media/properties/1/a.jpg"), "/media/properties/1/a.jpg")

    def test_external_urls_stay_untouched(self):
        url = "https://images.unsplash.com/photo.jpg"
        self.assertEqual(storage.resolve_media_url(url), url)
        self.assertTrue(storage.delete_stored(url))

    def test_private_and_public_links_use_different_ttl(self):
        ref = f"s3://{TEST_BUCKET}/tenants/t/a.pdf"
        private = storage.resolve_media_url(ref, private=True)
        public = storage.resolve_media_url(ref, private=False)
        self.assertIn("exp=300", private)
        self.assertIn(f"exp={6 * 24 * 3600}", public)

    def test_pdf_active_content_detector(self):
        self.assertEqual(storage.pdf_active_content(b"%PDF-1.4\n<< /JS (x) >>"), "/JS")
        self.assertEqual(storage.pdf_active_content(b"%PDF-1.4\n<< /JSON 1 >> /EmbeddedFiles"), "/EmbeddedFiles")
        self.assertEqual(storage.pdf_active_content(b"%PDF-1.4\n<< /Type /Catalog /OpenAction [1 0 R /Fit] >>"), "")


class RealClientEndpoints(SimpleTestCase):
    """Prawdziwy klient boto3 tworzy się bez połączenia z siecią, więc sprawdzamy sam adres."""

    def test_aws_presigned_link_uses_region(self):
        env = {
            "AWS_STORAGE_BUCKET_NAME": "b",
            "AWS_ACCESS_KEY_ID": "k",
            "AWS_SECRET_ACCESS_KEY": "s",
            "AWS_S3_REGION_NAME": "eu-central-1",
        }
        with mock.patch.dict(os.environ, env):
            client = storage._s3_client(storage._s3_config())
            url = client.generate_presigned_url(
                "get_object", Params={"Bucket": "b", "Key": "k.pdf"}, ExpiresIn=60
            )
        self.assertTrue(url.startswith("https://s3.eu-central-1.amazonaws.com/b/k.pdf?"), url)
        self.assertIn("X-Amz-Signature", url)
