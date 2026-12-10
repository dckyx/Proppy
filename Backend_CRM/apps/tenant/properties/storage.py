"""Zapis wszystkich plików aplikacji (galeria, dokumenty, umowy, logo, avatary, raporty PDF) w S3.

Nic nie ląduje na dysku aplikacji: bez konfiguracji S3 aplikacja nie startuje,
a pierwszy zapis zgłasza czytelny błąd (brak cichego fallbacku).
Wiele biur: klucze zawsze mają prefiks tenants/{schema}/…
Bucket prywatny: API daje tymczasowe linki (krótsza ważność dla dokumentów prywatnych).
Dev i produkcja używają prawdziwego AWS S3 (bez emulatorów).
"""

from __future__ import annotations

import logging
import os
import re
import uuid
import zlib
from pathlib import Path
from urllib.parse import urlparse

from django.conf import settings
from django.core.cache import cache
from django.core.exceptions import ImproperlyConfigured
from django.db import connection
from rest_framework.exceptions import APIException

from apps.tenant.properties.images import optimize_gallery_image


logger = logging.getLogger(__name__)


GALLERY_ALLOWED_MIME = frozenset(
    {
        "image/jpeg",
        "image/jpg",
        "image/png",
        "image/webp",
        "image/gif",
    }
)
GALLERY_ALLOWED_EXT = frozenset({".jpg", ".jpeg", ".png", ".webp", ".gif"})

DOCUMENT_ALLOWED_MIME = frozenset(
    {
        "application/pdf",
        "image/jpeg",
        "image/jpg",
        "image/png",
        "image/webp",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    }
)
DOCUMENT_ALLOWED_EXT = frozenset(
    {".pdf", ".jpg", ".jpeg", ".png", ".webp", ".doc", ".docx"}
)

# umowy: tylko PDF i skany JPG/PNG (bez Worda i WebP)
CONTRACT_ALLOWED_MIME = frozenset({"application/pdf", "image/jpeg", "image/jpg", "image/png"})
CONTRACT_ALLOWED_EXT = frozenset({".pdf", ".jpg", ".jpeg", ".png"})

DEFAULT_GALLERY_MAX_BYTES = 10 * 1024 * 1024  # 10 MB
DEFAULT_DOCUMENT_MAX_BYTES = 25 * 1024 * 1024  # 25 MB
DEFAULT_CONTRACT_MAX_BYTES = 25 * 1024 * 1024  # 25 MB

# zdjęcia publiczne mają długą ważność linku, bo adres jest zapamiętany i stały
DEFAULT_PUBLIC_URL_TTL = 6 * 24 * 3600  # 6 dni — galeria / dokumenty publiczne
DEFAULT_PRIVATE_URL_TTL = 300  # 5 min — dokumenty prywatne (CRM)

_S3_REF_RE = re.compile(r"^s3://([^/]+)/(.+)$")


class UploadValidationError(ValueError):
    """Błąd dla złego typu, rozszerzenia albo rozmiaru pliku."""


class StorageNotConfigured(APIException):
    """Brak konfiguracji S3 (nie zapisujemy plików na dysku, więc nie ma planu B)."""

    status_code = 503
    default_code = "storage_not_configured"
    default_detail = (
        "Magazyn plików (S3) nie jest skonfigurowany. "
        "Ustaw AWS_STORAGE_BUCKET_NAME oraz dane dostępu."
    )


class StorageError(APIException):
    """Zapis, odczyt albo usunięcie pliku w S3 nie powiodło się."""

    status_code = 503
    default_code = "storage_error"
    default_detail = "Magazyn plików jest chwilowo niedostępny. Spróbuj ponownie za chwilę."


def _tenant_schema(request=None) -> str:
    tenant = getattr(request, "tenant", None) if request is not None else None
    schema = getattr(tenant, "schema_name", None) if tenant is not None else None
    if not schema:
        schema = getattr(connection, "schema_name", None) or "public"
    return str(schema).strip() or "public"


def _env(*names: str, default: str = "") -> str:
    for name in names:
        value = os.environ.get(name)
        if value:
            return value
    return default


def _optional_s3_config() -> dict | None:
    bucket = _env("AWS_STORAGE_BUCKET_NAME")
    if not bucket:
        return None
    return {
        "bucket": bucket,
        "access": _env("AWS_ACCESS_KEY_ID") or None,
        "secret": _env("AWS_SECRET_ACCESS_KEY") or None,
        "region": _env("AWS_S3_REGION_NAME", "AWS_REGION") or None,
        "private": _env("AWS_S3_PRIVATE", default="true").lower()
        not in {"0", "false", "no", "off"},
        "sse": _env("AWS_S3_SSE", default="AES256") or None,
    }


def _s3_config() -> dict:
    """Zwraca konfigurację S3 albo zgłasza czytelny błąd (po polsku)."""
    cfg = _optional_s3_config()
    if cfg is None:
        raise StorageNotConfigured()
    return cfg


def storage_config_problems() -> list[str]:
    """Lista problemów z konfiguracją magazynu plików (pusta, gdy wszystko jest w porządku)."""
    cfg = _optional_s3_config()
    if cfg is None:
        return [
            "brak AWS_STORAGE_BUCKET_NAME (nazwa bucketa S3); "
            "pliki nie są zapisywane na dysku, więc S3 jest obowiązkowe"
        ]
    problems = []
    if not cfg["region"]:
        problems.append("brak AWS_S3_REGION_NAME (np. eu-central-1)")
    if bool(cfg["access"]) != bool(cfg["secret"]):
        problems.append("ustaw razem AWS_ACCESS_KEY_ID i AWS_SECRET_ACCESS_KEY")
    try:
        import boto3  # noqa: F401
    except ImportError:
        problems.append("brak pakietu boto3 (pip install -r requirements.txt)")
    return problems


def validate_storage_config() -> None:
    """Przerywa start aplikacji, gdy S3 nie jest skonfigurowane (fail fast)."""
    problems = storage_config_problems()
    if problems:
        raise ImproperlyConfigured(
            "Magazyn plików S3 jest źle skonfigurowany: " + "; ".join(problems) + "."
        )


def _s3_client(cfg: dict):
    try:
        import boto3
        from botocore.client import Config
    except ImportError as exc:
        raise StorageNotConfigured("Brak pakietu boto3 (pip install -r requirements.txt).") from exc

    client_kwargs: dict = {
        # SigV4 i regionalny endpoint, bo inaczej link trafia w us-east-1
        "config": Config(
            signature_version="s3v4",
            s3={"addressing_style": "virtual"},
        ),
        "region_name": cfg["region"],
        "endpoint_url": f"https://s3.{cfg['region']}.amazonaws.com",
    }
    if cfg["access"] and cfg["secret"]:
        client_kwargs["aws_access_key_id"] = cfg["access"]
        client_kwargs["aws_secret_access_key"] = cfg["secret"]
    return boto3.client("s3", **client_kwargs)


def _storage_ref(bucket: str, key: str) -> str:
    """Zwraca stałe odwołanie zapisane w bazie (nie tymczasowy link)."""
    return f"s3://{bucket}/{key}"


def parse_storage_ref(stored: str | None) -> tuple[str, str] | None:
    """Zwraca bucket i key dla odwołania s3:// albo adresu S3 naszego bucketa."""
    if not stored:
        return None
    stored = stored.strip()
    m = _S3_REF_RE.match(stored)
    if m:
        return m.group(1), m.group(2)

    cfg = _optional_s3_config()
    if not cfg:
        return None

    bucket = cfg["bucket"]

    # virtual-hosted: https://bucket.s3.amazonaws.com/key
    parsed = urlparse(stored)
    host = (parsed.hostname or "").lower()
    if host.startswith(f"{bucket.lower()}.s3.") or host == f"{bucket.lower()}.s3.amazonaws.com":
        key = parsed.path.lstrip("/")
        if key:
            return bucket, key

    return None


# na początku pliku sprawdzamy sygnaturę, bo rozszerzenie i MIME podaje klient
_SIGNATURES: dict[str, tuple[bytes, ...]] = {
    ".jpg": (b"\xff\xd8\xff",),
    ".jpeg": (b"\xff\xd8\xff",),
    ".png": (b"\x89PNG\r\n\x1a\n",),
    ".gif": (b"GIF87a", b"GIF89a"),
    ".webp": (b"RIFF",),  # dodatkowo WEBP w bajtach 8-12
    ".pdf": (b"%PDF-",),
    ".doc": (b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1",),
    ".docx": (b"PK\x03\x04",),
}


def content_matches_extension(ext: str, content: bytes) -> bool:
    signatures = _SIGNATURES.get(ext)
    if not signatures:
        return False
    head = content[:16]
    if not any(head.startswith(sig) for sig in signatures):
        return False
    if ext == ".webp":
        return content[8:12] == b"WEBP"
    return True


# nazwy PDF, które oznaczają skrypt, załącznik albo uruchomienie programu
# (/OpenAction samo w sobie jest zwykłym "otwórz na stronie X", a skrypt i tak ma /JavaScript albo /JS)
_PDF_ACTIVE_RE = re.compile(
    rb"/(JavaScript|JS|Launch|EmbeddedFiles?)(?![^\s()<>\[\]{}/%])"
)
_PDF_NAME_ESCAPE_RE = re.compile(rb"#([0-9A-Fa-f]{2})")
_PDF_STREAM_RE = re.compile(rb"stream\r?\n(.*?)endstream", re.DOTALL)
_PDF_MAX_INFLATED = 20 * 1024 * 1024


def _pdf_unescape_names(data: bytes) -> bytes:
    """/J#61vaScript to to samo co /JavaScript, więc zamieniamy zapis #xx na znaki."""
    return _PDF_NAME_ESCAPE_RE.sub(lambda m: bytes([int(m.group(1), 16)]), data)


def pdf_active_content(content: bytes) -> str:
    """
    Zwraca nazwę znalezionej aktywnej treści PDF albo pusty tekst.
    Sprawdza strukturę pliku (bez treści strumieni, żeby losowe bajty zdjęć nie dawały fałszywych trafień)
    oraz skompresowane strumienie obiektów (/ObjStm), w których nowoczesne PDF-y chowają słowniki.
    Ograniczenie: zaszyfrowany PDF nie jest sprawdzany w środku.
    """
    structure = _PDF_STREAM_RE.sub(b"stream\nendstream", content)
    found = _PDF_ACTIVE_RE.search(_pdf_unescape_names(structure))
    if found:
        return found.group(0).decode("ascii", "replace")

    budget = _PDF_MAX_INFLATED
    for match in _PDF_STREAM_RE.finditer(content):
        head = content[max(0, match.start() - 400) : match.start()]
        if b"/ObjStm" not in head:
            continue
        try:
            inflated = zlib.decompressobj().decompress(match.group(1), budget)
        except zlib.error:
            continue
        budget -= len(inflated)
        found = _PDF_ACTIVE_RE.search(_pdf_unescape_names(inflated))
        if found:
            return found.group(0).decode("ascii", "replace")
        if budget <= 0:
            break
    return ""


def _max_bytes(kind: str) -> int:
    if kind == "contract":
        return int(
            getattr(settings, "MEDIA_CONTRACT_MAX_BYTES", DEFAULT_CONTRACT_MAX_BYTES)
        )
    if kind == "gallery":
        return int(
            getattr(settings, "MEDIA_GALLERY_MAX_BYTES", DEFAULT_GALLERY_MAX_BYTES)
        )
    return int(
        getattr(settings, "MEDIA_DOCUMENT_MAX_BYTES", DEFAULT_DOCUMENT_MAX_BYTES)
    )


def validate_upload(uploaded_file, *, kind: str = "document") -> tuple[str, str, bytes]:
    """Sprawdza MIME, rozszerzenie i rozmiar pliku."""
    raw_name = getattr(uploaded_file, "name", "file") or "file"
    ext = Path(raw_name).suffix.lower()[:20]
    content_type = (
        getattr(uploaded_file, "content_type", None) or "application/octet-stream"
    ).lower().split(";")[0].strip()

    if kind == "gallery":
        allowed_mime, allowed_ext = GALLERY_ALLOWED_MIME, GALLERY_ALLOWED_EXT
        label = "zdjęć galerii"
    elif kind == "contract":
        allowed_mime, allowed_ext = CONTRACT_ALLOWED_MIME, CONTRACT_ALLOWED_EXT
        label = "umów"
    else:
        allowed_mime, allowed_ext = DOCUMENT_ALLOWED_MIME, DOCUMENT_ALLOWED_EXT
        label = "dokumentów"

    if ext not in allowed_ext:
        hint = " Dozwolone formaty: PDF, JPG, PNG." if kind == "contract" else ""
        raise UploadValidationError(
            f"Niedozwolone rozszerzenie dla {label}: {ext or '(brak)'}.{hint}"
        )
    if content_type not in allowed_mime:
        # niektórzy klienci wysyłają application/octet-stream
        if content_type not in {"application/octet-stream", "binary/octet-stream"}:
            raise UploadValidationError(
                f"Niedozwolony typ MIME dla {label}: {content_type}."
            )
        # w takim wypadku bierzemy typ z rozszerzenia
        mime_from_ext = {
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".png": "image/png",
            ".webp": "image/webp",
            ".gif": "image/gif",
            ".pdf": "application/pdf",
            ".doc": "application/msword",
            ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        }
        content_type = mime_from_ext.get(ext, content_type)

    content = uploaded_file.read()
    max_bytes = _max_bytes(kind)
    if len(content) > max_bytes:
        mb = max_bytes / (1024 * 1024)
        raise UploadValidationError(
            f"Plik za duży (max {mb:.0f} MB dla {label})."
        )
    if len(content) == 0:
        raise UploadValidationError("Pusty plik.")
    if not content_matches_extension(ext, content):
        raise UploadValidationError(
            f"Zawartość pliku nie pasuje do rozszerzenia {ext}."
        )
    if kind == "contract" and ext == ".pdf":
        active = pdf_active_content(content)
        if active:
            raise UploadValidationError(
                "PDF zawiera aktywną treść (skrypty, załączniki lub uruchamianie programów), "
                f"więc nie można go przyjąć ({active}). Zapisz umowę jako zwykły PDF albo skan."
            )

    return content_type[:50], ext, content


def put_object(
    key: str, content: bytes, content_type: str, cache_control: str | None = None
) -> str:
    """Zapisuje plik w S3 i zwraca stałe odwołanie s3://bucket/key (błąd: StorageError)."""
    cfg = _s3_config()
    client = _s3_client(cfg)

    put_kwargs: dict = {
        "Bucket": cfg["bucket"],
        "Key": key,
        "Body": content,
        "ContentType": content_type or "application/octet-stream",
    }
    if cache_control:
        put_kwargs["CacheControl"] = cache_control
    sse = cfg["sse"]
    if sse and sse.upper() not in {"NONE", "OFF", "FALSE", "0"}:
        put_kwargs["ServerSideEncryption"] = sse

    try:
        client.put_object(**put_kwargs)
    except Exception as exc:
        logger.warning("S3: nie udało się zapisać %s", key, exc_info=True)
        raise StorageError() from exc
    return _storage_ref(cfg["bucket"], key)


def _public_object_url(cfg: dict, key: str) -> str:
    return f"https://{cfg['bucket']}.s3.{cfg['region']}.amazonaws.com/{key}"


def resolve_media_url(
    stored: str | None,
    *,
    private: bool = False,
    expires_in: int | None = None,
) -> str | None:
    """
    Zamienia odwołanie z bazy na adres do pobrania.
    Dla S3 (bucket prywatny) - tymczasowy link GET, a zewnętrzne adresy http(s) zostają bez zmian.
    """
    if not stored:
        return None

    parsed = parse_storage_ref(stored)
    if parsed is None:
        return stored

    bucket, key = parsed
    cfg = _s3_config()

    # bucket publiczny (AWS_S3_PRIVATE=false): stały adres bez podpisu
    if not cfg["private"] and not private:
        return _public_object_url(cfg, key)

    if expires_in is None:
        if private:
            expires_in = int(
                getattr(settings, "MEDIA_PRIVATE_URL_TTL", DEFAULT_PRIVATE_URL_TTL)
            )
        else:
            expires_in = int(
                getattr(settings, "MEDIA_PUBLIC_URL_TTL", DEFAULT_PUBLIC_URL_TTL)
            )

    # podpisany adres zapamiętujemy, bo inaczej zmieniałby się przy każdym zapytaniu i przeglądarka nie użyłaby cache
    expires_in = max(60, expires_in)
    cache_key = f"media-url:{bucket}:{key}:{int(private)}"
    cached = cache.get(cache_key)
    if cached:
        return cached

    client = _s3_client(cfg)

    # przeglądarka może trzymać zdjęcie do doby
    browser_ttl = min(expires_in, 300 if private else 86_400)
    try:
        url = client.generate_presigned_url(
            "get_object",
            Params={
                "Bucket": bucket,
                "Key": key,
                "ResponseCacheControl": (
                    f"{'private' if private else 'public'}, max-age={browser_ttl}"
                ),
            },
            ExpiresIn=expires_in,
        )
    except Exception:
        logger.warning("S3: nie udało się podpisać adresu %s", stored, exc_info=True)
        return stored

    # ważność jest trochę krótsza niż podpis, żeby nie oddać adresu tuż przed wygaśnięciem
    cache.set(cache_key, url, timeout=int(expires_in * 0.8))
    return url


# nazwy plików mają losowy UUID, więc zawartość pliku nigdy się nie zmienia
IMMUTABLE_CACHE = "public, max-age=31536000, immutable"


def variant_ref(stored: str, width: int) -> str:
    """Zwraca odwołanie do wariantu WebP: .../abc.jpg zamienia na .../abc_480.webp."""
    base, _ext = os.path.splitext(stored)
    return f"{base}_{width}.webp"


def write_stored(
    ref: str, content: bytes, content_type: str, cache_control: str | None = None
) -> bool:
    """Zapisuje plik pod istniejącym odwołaniem s3://… (False, gdy odwołanie nie wskazuje na S3)."""
    parsed = parse_storage_ref(ref)
    if parsed is None:
        return False
    try:
        put_object(parsed[1], content, content_type, cache_control)
    except StorageError:
        return False
    return True


def download_stored(stored: str) -> bytes | None:
    """Pobiera zawartość pliku z S3 (None, gdy odwołanie jest obce albo pliku nie da się pobrać)."""
    parsed = parse_storage_ref(stored)
    if parsed is None:
        return None
    client = _s3_client(_s3_config())
    try:
        return client.get_object(Bucket=parsed[0], Key=parsed[1])["Body"].read()
    except Exception:
        logger.warning("S3: nie udało się pobrać %s", stored, exc_info=True)
        return None


def _pick_width(widths: list[int], target: int) -> int:
    """Zwraca najmniejszy wariant, który nie jest mniejszy niż `target`."""
    return next((w for w in widths if w >= target), widths[-1])


def image_urls(stored: str | None, variants: list[int] | None) -> dict:
    """Zwraca adresy zdjęcia dla API: url, medium_url, thumb_url i srcset."""
    widths = sorted(variants or [])
    if not stored:
        return {"url": None, "medium_url": None, "thumb_url": None, "srcset": ""}
    if not widths:
        original = resolve_media_url(stored, private=False)
        return {"url": original, "medium_url": original, "thumb_url": original, "srcset": ""}

    urls = {w: resolve_media_url(variant_ref(stored, w), private=False) for w in widths}
    return {
        "url": urls[widths[-1]],
        "medium_url": urls[_pick_width(widths, 960)],
        "thumb_url": urls[widths[0]],
        "srcset": ", ".join(f"{url} {w}w" for w, url in urls.items()),
    }


def delete_stored_variants(stored: str | None, variants: list[int] | None) -> None:
    """Usuwa warianty WebP zdjęcia (oryginał usuwa ten, kto woła funkcję)."""
    if stored:
        for width in variants or []:
            delete_stored(variant_ref(stored, width))


def delete_stored(stored: str | None) -> bool:
    """Usuwa obiekt z S3. Zewnętrzne adresy http(s) zostawia, bo nie są naszymi plikami."""
    if not stored:
        return True

    parsed = parse_storage_ref(stored)
    if parsed is None:
        if not stored.startswith(("http://", "https://")):
            # stare odwołanie do dysku (przed migrate_media_to_s3), nie mamy już z czego usunąć
            logger.warning("Pominięto usuwanie nieznanego odwołania: %s", stored)
            return False
        return True

    bucket, key = parsed
    client = _s3_client(_s3_config())
    try:
        client.delete_object(Bucket=bucket, Key=key)
        return True
    except Exception:
        logger.warning("S3: nie udało się usunąć %s", key, exc_info=True)
        return False


def save_upload(
    request,
    uploaded_file,
    *,
    folder: str = "uploads",
    kind: str = "document",
    watermark: dict | None = None,
    watermark_logo: bytes | None = None,
) -> dict:
    """
    Zapisuje plik i zwraca {url, name, size, mime, key}.
    Dla galerii z `watermark` zapisuje też kopię ze znakiem (`watermark_url`).
    `url` to stałe odwołanie s3://bucket/key, a nie tymczasowy link.
    `kind`: "gallery" (zdjęcia), "document" (dokumenty ofert), "contract" (tylko PDF/JPG/PNG).
    Klucz: tenants/{schema}/{folder}/{uuid}{ext}.
    """
    content_type, ext, content = validate_upload(uploaded_file, kind=kind)
    variants: dict[int, bytes] = {}
    if kind == "gallery":
        # zdjęcie zamieniamy na SDR/sRGB (bez HDR), oryginał do 2400 px i lekkie warianty WebP
        optimized = optimize_gallery_image(content, content_type)
        content, content_type, variants = (
            optimized.content,
            optimized.mime,
            optimized.variants,
        )
    raw_name = getattr(uploaded_file, "name", "file") or "file"
    schema = _tenant_schema(request)
    # folder jest bez ukośnika na początku (np. properties/12/gallery)
    folder = folder.strip("/").replace("..", "")
    key = f"tenants/{schema}/{folder}/{uuid.uuid4().hex}{ext}"

    cache_control = IMMUTABLE_CACHE if kind == "gallery" else None
    storage_url = put_object(key, content, content_type, cache_control)

    for width, data in variants.items():
        write_stored(variant_ref(storage_url, width), data, "image/webp", IMMUTABLE_CACHE)

    watermark_url = ""
    if kind == "gallery" and watermark:
        watermark_url = save_watermarked_copy(
            storage_url, content, watermark, watermark_logo, request=request
        )

    return {
        "url": storage_url,
        "key": key,
        "name": Path(raw_name).name[:255],
        "size": len(content),
        "mime": content_type[:50],
        "variants": sorted(variants),
        "watermark_url": watermark_url,
    }


def watermark_ref(stored: str) -> str:
    """Zwraca odwołanie do kopii ze znakiem: .../abc.jpg zamienia na .../abc_wm1a2b3c4d.jpg."""
    base, ext = os.path.splitext(stored)
    return f"{base}_wm{uuid.uuid4().hex[:8]}{ext}"


def save_watermarked_copy(
    stored: str,
    content: bytes,
    watermark: dict,
    logo_bytes: bytes | None,
    *,
    request=None,
) -> str:
    """Robi i zapisuje kopię ze znakiem obok oryginału (razem z wariantami WebP)."""
    from apps.tenant.properties.watermark import build_watermarked

    marked = build_watermarked(content, watermark, logo_bytes)
    if marked is None:
        return ""
    ref = watermark_ref(stored)
    if not write_stored(ref, marked.content, marked.mime, IMMUTABLE_CACHE):
        return ""
    for width, data in marked.variants.items():
        write_stored(variant_ref(ref, width), data, "image/webp", IMMUTABLE_CACHE)
    return ref
