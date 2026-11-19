"""
Uzupełnia lekkie warianty WebP dla zdjęć galerii dodanych przed optymalizacją.

Dla każdego zdjęcia bez wariantów: pobiera oryginał, tworzy warianty 480/960/1600 px,
zapisuje je obok oryginału (nowe pliki) i zapamiętuje ich szerokości w bazie.
Oryginałów nie zmienia ani nie usuwa — polecenie można bezpiecznie uruchamiać wielokrotnie.

    python manage.py optimize_gallery --dry-run
    python manage.py optimize_gallery
    python manage.py optimize_gallery --schema hobby-housing
"""

from __future__ import annotations

from django.core.management.base import BaseCommand
from django_tenants.utils import get_tenant_model, schema_context

from apps.tenant.properties.images import build_variants
from apps.tenant.properties.models import PropertyGallery
from apps.tenant.properties.storage import (
    IMMUTABLE_CACHE,
    download_stored,
    variant_ref,
    write_stored,
)


class Command(BaseCommand):
    help = "Tworzy warianty WebP dla istniejących zdjęć galerii (oryginały zostają bez zmian)."

    def add_arguments(self, parser):
        parser.add_argument("--schema", help="Tylko jedno biuro (nazwa schematu).")
        parser.add_argument(
            "--dry-run", action="store_true", help="Tylko policz, nic nie zapisuj."
        )

    def handle(self, *args, **options):
        tenants = get_tenant_model().objects.exclude(schema_name="public")
        if options["schema"]:
            tenants = tenants.filter(schema_name=options["schema"])

        done = skipped = failed = 0
        for tenant in tenants:
            with schema_context(tenant.schema_name):
                pending = list(PropertyGallery.objects.filter(variants=[]))
                if not pending:
                    continue
                self.stdout.write(f"{tenant.schema_name}: {len(pending)} zdjęć do uzupełnienia")

                for item in pending:
                    label = f"  #{item.pk} ({item.file_size / 1e6:.1f} MB)"
                    if options["dry_run"]:
                        self.stdout.write(f"{label} — pominięto (dry-run)")
                        skipped += 1
                        continue

                    content = download_stored(item.image_url)
                    if content is None and item.image_url.startswith(("http://", "https://")):
                        self.stdout.write(f"{label} — zewnętrzny adres, pominięto")
                        skipped += 1
                        continue
                    variants = build_variants(content) if content else {}
                    if not variants:
                        self.stdout.write(self.style.WARNING(f"{label} — nie udało się przetworzyć"))
                        failed += 1
                        continue

                    written = [
                        width
                        for width, data in variants.items()
                        if write_stored(
                            variant_ref(item.image_url, width), data, "image/webp", IMMUTABLE_CACHE
                        )
                    ]
                    if len(written) != len(variants):
                        self.stdout.write(self.style.ERROR(f"{label} — błąd zapisu wariantów"))
                        failed += 1
                        continue

                    item.variants = sorted(written)
                    item.save(update_fields=["variants"])
                    sizes = ", ".join(f"{w}px={len(variants[w]) / 1024:.0f}KB" for w in item.variants)
                    self.stdout.write(self.style.SUCCESS(f"{label} -> {sizes}"))
                    done += 1

        self.stdout.write(f"Gotowe: {done} przetworzonych, {skipped} pominiętych, {failed} błędów.")
