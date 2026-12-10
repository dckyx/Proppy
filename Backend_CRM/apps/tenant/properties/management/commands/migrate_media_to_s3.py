"""
Przenosi stare pliki z dysku (MEDIA_ROOT) do S3 i przepisuje odwołania w bazie na s3://bucket/key.

To jedyne miejsce w aplikacji, które jeszcze czyta dysk. Aplikacja sama niczego już na dysk nie zapisuje.

Co obsługuje (per schemat biura):
  - zdjęcia galerii razem z wariantami WebP i kopiami ze znakiem wodnym,
  - dokumenty ofert, pliki umów, zdjęcia użytkowników, raporty PDF wycen,
  - logo i znak wodny biura (theme_settings w schemacie public).
Odwołania w formie /media/…, http://host/media/… i ścieżki względne są szukane w katalogu --media-root.
Opcjonalnie (--from-s3-bucket) kopiuje też obiekty ze starego bucketa S3 do bieżącego.

Źródeł nie kasuje, chyba że podasz --delete-source (dotyczy tylko plików lokalnych i tylko
tych, które zostały skopiowane, a odwołanie w bazie przepisane). Polecenie można uruchamiać wiele razy.

    python manage.py migrate_media_to_s3 --dry-run
    python manage.py migrate_media_to_s3 --media-root /legacy-media
    python manage.py migrate_media_to_s3 --schema biuro_a --delete-source
    python manage.py migrate_media_to_s3 --from-s3-bucket stary-bucket   # klucze: MIGRATE_SRC_AWS_*
"""

from __future__ import annotations

import mimetypes
import os
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django_tenants.utils import get_tenant_model, schema_context

from apps.tenant.crm.models import AgencyContract
from apps.tenant.operations.models import ValuationRecord
from apps.tenant.properties.models import PropertyDocument, PropertyGallery
from apps.tenant.properties.storage import (
    IMMUTABLE_CACHE,
    StorageError,
    _s3_config,
    parse_storage_ref,
    put_object,
    storage_config_problems,
    variant_ref,
)
from apps.tenant.users.models import User

MEDIA_MARKER = "/media/"


class Stats:
    def __init__(self):
        self.migrated = 0
        self.already = 0
        self.external = 0
        self.missing = 0
        self.failed = 0
        self.files = 0

    def line(self) -> str:
        return (
            f"przeniesiono rekordów: {self.migrated} (plików: {self.files}), "
            f"już w S3: {self.already}, zewnętrzne adresy: {self.external}, "
            f"brak pliku źródłowego: {self.missing}, błędy: {self.failed}"
        )


class Command(BaseCommand):
    help = "Przenosi pliki z lokalnego MEDIA_ROOT do S3 i przepisuje odwołania w bazie."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="Tylko pokaż, nic nie zapisuj.")
        parser.add_argument("--schema", help="Tylko jedno biuro (nazwa schematu).")
        parser.add_argument(
            "--media-root",
            default=os.environ.get("LEGACY_MEDIA_ROOT") or str(settings.BASE_DIR / "media"),
            help="Katalog ze starymi plikami (domyślnie LEGACY_MEDIA_ROOT albo Backend_CRM/media).",
        )
        parser.add_argument(
            "--delete-source",
            action="store_true",
            help="Po udanym przeniesieniu usuń skopiowane pliki lokalne (S3 źródłowe zostaje).",
        )
        parser.add_argument(
            "--from-s3-bucket",
            help="Skopiuj też obiekty z tego starego bucketa S3 (dane: MIGRATE_SRC_AWS_ACCESS_KEY_ID, "
            "MIGRATE_SRC_AWS_SECRET_ACCESS_KEY, MIGRATE_SRC_AWS_REGION).",
        )

    # ---- start ----------------------------------------------------------------------------

    def handle(self, *args, **options):
        problems = storage_config_problems()
        if problems:
            raise CommandError("S3 nie jest skonfigurowane: " + "; ".join(problems) + ".")
        self.dry = options["dry_run"]
        self.delete_source = options["delete_source"]
        self.root = Path(options["media_root"]).resolve()
        self.cfg = _s3_config()
        self.src_bucket = options["from_s3_bucket"]
        self.src_client = self._source_client() if self.src_bucket else None
        if not self.root.is_dir():
            self.stdout.write(
                self.style.WARNING(f"Katalog {self.root} nie istnieje, pliki lokalne pominięto.")
            )

        self.stdout.write(
            f"Docelowy bucket: {self.cfg['bucket']}"
            + (" (dry-run)" if self.dry else "")
            + (f", źródło S3: {self.src_bucket}" if self.src_bucket else "")
        )

        tenants = get_tenant_model().objects.exclude(schema_name="public")
        if options["schema"]:
            tenants = tenants.filter(schema_name=options["schema"])

        self.stats = Stats()
        for tenant in list(tenants):
            schema = tenant.schema_name
            self.stdout.write(f"== {schema}")
            self._theme(tenant)
            with schema_context(schema):
                self._gallery(schema)
                self._simple(PropertyDocument.objects.all(), "file_url", schema, "dokument")
                self._simple(
                    AgencyContract.objects.exclude(file_name=""), "file_url", schema, "umowa"
                )
                self._simple(
                    User.objects.exclude(photo_url__isnull=True).exclude(photo_url=""),
                    "photo_url",
                    schema,
                    "avatar",
                )
                self._simple(
                    ValuationRecord.objects.exclude(pdf_url=""), "pdf_url", schema, "wycena"
                )

        self.stdout.write(self.style.SUCCESS("Gotowe: " + self.stats.line()))
        if self.stats.missing or self.stats.failed:
            self.stdout.write(
                self.style.WARNING(
                    "Rekordy z brakiem pliku albo błędem zostały bez zmian w bazie (ponów po poprawce)."
                )
            )

    # ---- źródła ---------------------------------------------------------------------------

    def _source_client(self):
        import boto3
        from botocore.client import Config

        env = os.environ
        region = env.get("MIGRATE_SRC_AWS_REGION") or None
        kwargs = {
            "config": Config(signature_version="s3v4", s3={"addressing_style": "virtual"})
        }
        if env.get("MIGRATE_SRC_AWS_ACCESS_KEY_ID"):
            kwargs["aws_access_key_id"] = env["MIGRATE_SRC_AWS_ACCESS_KEY_ID"]
            kwargs["aws_secret_access_key"] = env.get("MIGRATE_SRC_AWS_SECRET_ACCESS_KEY", "")
        if region:
            kwargs["endpoint_url"] = f"https://s3.{region}.amazonaws.com"
        if region:
            kwargs["region_name"] = region
        return boto3.client("s3", **kwargs)

    def _local_rel(self, ref: str) -> str | None:
        """Ścieżka względem MEDIA_ROOT dla odwołania lokalnego (None, gdy to nie jest plik lokalny)."""
        if ref.startswith("s3://"):
            return None
        idx = ref.find(MEDIA_MARKER)
        if idx >= 0:
            return ref[idx + len(MEDIA_MARKER) :]
        if ref.startswith(("http://", "https://")):
            return None
        return ref.lstrip("/")

    def _target_key(self, rel: str, schema: str) -> str:
        """Klucz w S3: tenants/{schemat}/… (stare układy ścieżek są sprowadzane do tego wzoru)."""
        if rel.startswith("tenants/"):
            return rel
        prefix = f"valuations/{schema}/"
        if rel.startswith(prefix):
            rel = "valuations/" + rel[len(prefix) :]
        return f"tenants/{schema}/{rel}"

    # ---- kopiowanie -----------------------------------------------------------------------

    def _read_local(self, rel: str) -> bytes | None:
        path = (self.root / rel).resolve()
        # nie wychodzimy poza katalog z plikami (np. ../ w odwołaniu)
        if not path.is_relative_to(self.root) or not path.is_file():
            return None
        return path.read_bytes()

    def _read_s3(self, key: str) -> bytes | None:
        try:
            return self.src_client.get_object(Bucket=self.src_bucket, Key=key)["Body"].read()
        except Exception:  # noqa: BLE001 - brak obiektu albo uprawnień to po prostu "brak pliku"
            return None

    def _copy_one(self, source: tuple[str, str], key: str, *, variant: bool, immutable: bool) -> str:
        """Kopiuje jeden plik. Zwraca "ok", "missing" albo "failed"."""
        kind, where = source
        content = self._read_local(where) if kind == "local" else self._read_s3(where)
        if content is None:
            return "missing"
        if self.dry:
            return "ok"
        ctype = "image/webp" if variant else (mimetypes.guess_type(key)[0] or "application/octet-stream")
        try:
            put_object(key, content, ctype, IMMUTABLE_CACHE if immutable else None)
        except StorageError:
            return "failed"
        return "ok"

    def _resolve(self, ref: str, schema: str):
        """Zwraca (źródło, klucz docelowy) albo status: "already", "external"."""
        parsed = parse_storage_ref(ref) if ref.startswith("s3://") else None
        if ref.startswith("s3://"):
            if parsed and parsed[0] == self.cfg["bucket"]:
                return "already"
            if parsed and self.src_bucket and parsed[0] == self.src_bucket:
                key = parsed[1]
                if not key.startswith("tenants/"):
                    key = self._target_key(key, schema)
                return ("s3", parsed[1]), key
            return "external"  # obcy bucket bez --from-s3-bucket
        rel = self._local_rel(ref)
        if rel is None:
            return "external"
        return ("local", rel), self._target_key(rel, schema)

    def _move(self, ref: str, schema: str, label: str, *, variants=(), immutable=False):
        """Przenosi plik z wariantami. Zwraca nowe odwołanie albo status (str) bez zmiany."""
        resolved = self._resolve(ref, schema)
        if resolved == "already":
            self.stats.already += 1
            return None
        if resolved == "external":
            self.stats.external += 1
            return None
        source, key = resolved
        result = self._copy_one(source, key, variant=False, immutable=immutable)
        if result != "ok":
            level = self.style.WARNING if result == "missing" else self.style.ERROR
            self.stdout.write(level(f"  {label}: {result} ({ref})"))
            if result == "missing":
                self.stats.missing += 1
            else:
                self.stats.failed += 1
            return None
        copied = [source]
        self.stats.files += 1
        for width in variants:
            v_source = (source[0], variant_ref(source[1], width))
            v_key = variant_ref(key, width)
            if self._copy_one(v_source, v_key, variant=True, immutable=True) == "ok":
                copied.append(v_source)
                self.stats.files += 1
        new_ref = f"s3://{self.cfg['bucket']}/{key}"
        self.stdout.write(f"  {label}: {ref} -> {new_ref}")
        return new_ref, copied

    def _drop_sources(self, copied):
        """Po przepisaniu odwołania usuwa skopiowane pliki lokalne (tylko z --delete-source)."""
        if not self.delete_source or self.dry:
            return
        for kind, where in copied:
            if kind != "local":
                continue
            path = (self.root / where).resolve()
            if path.is_relative_to(self.root) and path.is_file():
                path.unlink()

    # ---- rodzaje rekordów -----------------------------------------------------------------

    def _simple(self, queryset, field: str, schema: str, label: str):
        for obj in list(queryset):
            ref = getattr(obj, field) or ""
            moved = self._move(ref, schema, f"{label} #{obj.pk}") if ref else None
            if not moved:
                continue
            new_ref, copied = moved
            if not self.dry:
                type(obj).objects.filter(pk=obj.pk).update(**{field: new_ref})
                self._drop_sources(copied)
            self.stats.migrated += 1

    def _gallery(self, schema: str):
        for item in list(PropertyGallery.objects.all()):
            widths = item.variants or []
            updates = {}
            for field in ("image_url", "watermark_url"):
                ref = getattr(item, field) or ""
                if not ref:
                    continue
                moved = self._move(
                    ref, schema, f"zdjęcie #{item.pk} ({field})", variants=widths, immutable=True
                )
                if moved:
                    updates[field] = moved
            if not updates:
                continue
            if not self.dry:
                PropertyGallery.objects.filter(pk=item.pk).update(
                    **{field: new for field, (new, _c) in updates.items()}
                )
                for _new, copied in updates.values():
                    self._drop_sources(copied)
            self.stats.migrated += 1

    def _theme(self, tenant):
        """Logo i znak wodny biura leżą w theme_settings (schemat public)."""
        theme = dict(tenant.theme_settings or {})
        changed = False
        copied_all = []
        for key in ("logo_ref", "watermark_image_ref"):
            ref = theme.get(key) or ""
            if not ref:
                continue
            moved = self._move(ref, tenant.schema_name, f"biuro {key}", immutable=False)
            if moved:
                theme[key] = moved[0]
                copied_all += moved[1]
                changed = True
        if changed:
            if not self.dry:
                type(tenant).objects.filter(pk=tenant.pk).update(theme_settings=theme)
                self._drop_sources(copied_all)
            self.stats.migrated += 1
