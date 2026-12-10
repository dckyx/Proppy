"""Fałszywy S3 w pamięci dla testów: bez dysku i bez sieci."""

from __future__ import annotations

import io
import os
from unittest import mock

from django.test import override_settings

TEST_BUCKET = "test-bucket"


class FakeNoSuchKey(Exception):
    pass


class FakeS3Client:
    """Minimalny zamiennik klienta boto3 (put/get/delete/head i podpisany link)."""

    def __init__(self):
        self.objects: dict[tuple[str, str], dict] = {}
        self.fail_puts = False

    def put_object(self, **kwargs):
        if self.fail_puts:
            raise RuntimeError("S3 niedostępne (test)")
        body = kwargs["Body"]
        self.objects[(kwargs["Bucket"], kwargs["Key"])] = {
            "Body": body if isinstance(body, bytes) else bytes(body),
            "ContentType": kwargs.get("ContentType"),
            "CacheControl": kwargs.get("CacheControl"),
            "ServerSideEncryption": kwargs.get("ServerSideEncryption"),
        }
        return {}

    def get_object(self, Bucket, Key):
        item = self.objects.get((Bucket, Key))
        if item is None:
            raise FakeNoSuchKey(Key)
        return {"Body": io.BytesIO(item["Body"]), "ContentType": item["ContentType"]}

    def head_object(self, Bucket, Key):
        if (Bucket, Key) not in self.objects:
            raise FakeNoSuchKey(Key)
        return {}

    def delete_object(self, Bucket, Key):
        self.objects.pop((Bucket, Key), None)
        return {}

    def generate_presigned_url(self, op, Params, ExpiresIn):
        return f"https://fake-s3.test/{Params['Bucket']}/{Params['Key']}?exp={ExpiresIn}"

    def keys(self, prefix: str = "") -> list[str]:
        return sorted(k for (_b, k) in self.objects if k.startswith(prefix))


class FakeS3Mixin:
    """Mixin do TestCase: podmienia klienta S3, ustawia zmienne środowiska i pamięć podręczną."""

    s3: FakeS3Client

    def setUp(self):
        super().setUp()
        self.s3 = FakeS3Client()
        env = mock.patch.dict(
            os.environ,
            {
                "AWS_STORAGE_BUCKET_NAME": TEST_BUCKET,
                "AWS_ACCESS_KEY_ID": "test",
                "AWS_SECRET_ACCESS_KEY": "test",
                "AWS_S3_REGION_NAME": "eu-central-1",
                "AWS_S3_PRIVATE": "true",
                "AWS_S3_SSE": "AES256",
            },
        )
        client = mock.patch(
            "apps.tenant.properties.storage._s3_client",
            side_effect=lambda cfg: self.s3,
        )
        # adresy zdjęć są cache'owane, a testy nie mają dotykać Redisa
        cache = override_settings(
            CACHES={"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
        )
        for patcher in (env, client):
            patcher.start()
            self.addCleanup(patcher.stop)
        cache.enable()
        self.addCleanup(cache.disable)
