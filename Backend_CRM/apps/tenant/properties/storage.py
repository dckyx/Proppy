"""Zapis plików galerii i dokumentów - lokalnie w MEDIA_ROOT albo opcjonalnie S3/MinIO.

Wiele biur: klucze zawsze mają prefiks tenants/{schema}/…
Bucket prywatny: API daje tymczasowe linki (krótsza ważność dla dokumentów prywatnych).
"""

from __future__ import annotations

import logging

import os
import re
import uuid
from pathlib import Path
from urllib.parse import urlparse

from django.conf import settings
from django.core.cache import cache
from django.db import connection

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

DEFAULT_GALLERY_MAX_BYTES = 10 * 1024 * 1024  # 10 MB
DEFAULT_DOCUMENT_MAX_BYTES = 25 * 1024 * 1024  # 25 MB

# zdjęcia publiczne mają długą ważność linku, bo adres jest zapamiętany i stały
DEFAULT_PUBLIC_URL_TTL = 6 * 24 * 3600  # 6 dni — galeria / dokumenty publiczne
DEFAULT_PRIVATE_URL_TTL = 300  # 5 min — dokumenty prywatne (CRM)

_S3_REF_RE = re.compile(r"^s3://([^/]+)/(.+)$")


class UploadValidationError(ValueError):
    """Błąd dla złego typu, rozszerzenia albo rozmiaru pliku."""


def _media_root() -> Path:
    root = Path(getattr(settings, "MEDIA_ROOT", settings.BASE_DIR / "media"))
    root.mkdir(parents=True, exist_ok=True)
    return root


def _public_base(request) -> str:
    configured = getattr(settings, "MEDIA_PUBLIC_BASE", "").rstrip("/")
    if configured:
        return configured
    if request is not None:
        return request.build_absolute_uri("/media").rstrip("/")
    return "/media"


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


def _s3_config() -> dict | None:
    bucket = _env("AWS_STORAGE_BUCKET_NAME", "MINIO_BUCKET")
    if not bucket:
        return None
    return {
        "bucket": bucket,
        "endpoint": _env("AWS_S3_ENDPOINT_URL", "MINIO_ENDPOINT") or None,
        "access": _env("AWS_ACCESS_KEY_ID", "MINIO_ACCESS_KEY") or None,
        "secret": _env("AWS_SECRET_ACCESS_KEY", "MINIO_SECRET_KEY") or None,
        "region": _env("AWS_S3_REGION_NAME", "AWS_REGION") or None,
        "public_base": _env("AWS_S3_PUBLIC_URL", "MINIO_PUBLIC_URL").rstrip("/")
        or None,
        "private": _env("AWS_S3_PRIVATE", "MEDIA_S3_PRIVATE", default="true").lower()
        not in {"0", "false", "no", "off"},
        "sse": _env("AWS_S3_SSE", default="AES256") or None,
    }


def _s3_client(cfg: dict):
    try:
        import boto3
        from botocore.client import Config
    except ImportError:
        return None

    client_kwargs: dict = {
        # SigV4 i regionalny endpoint, bo inaczej link trafia w us-east-1
        "config": Config(
            signature_version="s3v4",
            s3={"addressing_style": "virtual"},
        ),
    }
    if cfg["access"] and cfg["secret"]:
        client_kwargs["aws_access_key_id"] = cfg["access"]
        client_kwargs["aws_secret_access_key"] = cfg["secret"]
    if cfg["endpoint"]:
        client_kwargs["endpoint_url"] = cfg["endpoint"]
    elif cfg["region"]:
        client_kwargs["endpoint_url"] = f"https://s3.{cfg['region']}.amazonaws.com"
    if cfg["region"]:
        client_kwargs["region_name"] = cfg["region"]
    return boto3.client("s3", **client_kwargs)


def _storage_ref(bucket: str, key: str) -> str:
    """Zwraca stałe odwołanie zapisane w bazie (nie tymczasowy link)."""
    return f"s3://{bucket}/{key}"


def parse_storage_ref(stored: str | None) -> tuple[str, str] | None:
    """Zwraca bucket i key dla odwołania s3:// albo znanego adresu S3/MinIO."""
    if not stored:
        return None
    stored = stored.strip()
    m = _S3_REF_RE.match(stored)
    if m:
        return m.group(1), m.group(2)

    cfg = _s3_config()
    if not cfg:
        return None

    bucket = cfg["bucket"]
    public = cfg["public_base"]
    endpoint = (cfg["endpoint"] or "").rstrip("/")

    if public and stored.startswith(f"{public}/"):
        return bucket, stored[len(public) + 1 :]

    # path-style: http://endpoint/bucket/key
    if endpoint and stored.startswith(f"{endpoint}/"):
        rest = stored[len(endpoint) + 1 :]
        prefix = f"{bucket}/"
        if rest.startswith(prefix):
            return bucket, rest[len(prefix) :]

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


def _max_bytes(kind: str) -> int:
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
    else:
        allowed_mime, allowed_ext = DOCUMENT_ALLOWED_MIME, DOCUMENT_ALLOWED_EXT
        label = "dokumentów"

    if ext not in allowed_ext:
        raise UploadValidationError(
            f"Niedozwolone rozszerzenie dla {label}: {ext or '(brak)'}."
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

    return content_type[:50], ext, content


def _upload_s3(
    key: str, content: bytes, content_type: str, cache_control: str | None = None
) -> str | None:
    """Zapisuje plik do S3/MinIO i zwraca s3://bucket/key."""
    cfg = _s3_config()
    if not cfg:
        return None
    # potrzebne są klucze albo domyślne dane dostępu (rola IAM)
    client = _s3_client(cfg)
    if client is None:
        return None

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
    except Exception:
        logger.warning("S3: nie udało się zapisać %s", key, exc_info=True)
        return None
    return _storage_ref(cfg["bucket"], key)


def _public_object_url(cfg: dict, key: str) -> str:
    if cfg["public_base"]:
        return f"{cfg['public_base']}/{key}"
    if cfg["endpoint"]:
        return f"{cfg['endpoint'].rstrip('/')}/{cfg['bucket']}/{key}"
    return f"https://{cfg['bucket']}.s3.amazonaws.com/{key}"


def resolve_media_url(
    stored: str | None,
    *,
    private: bool = False,
    expires_in: int | None = None,
) -> str | None:
    """
    Zamienia odwołanie z bazy na adres do pobrania.
    Dla S3 (bucket prywatny) - tymczasowy link GET, a stare lokalne http(s) zostają bez zmian.
    """
    if not stored:
        return None

    parsed = parse_storage_ref(stored)
    if parsed is None:
        return stored

    bucket, key = parsed
    cfg = _s3_config()
    if not cfg:
        return stored

    # dev/MinIO z publicznym bucketem, opcjonalnie stały adres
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
    if client is None:
        return stored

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


def _local_path(stored: str) -> Path | None:
    """Zwraca ścieżkę pliku w MEDIA_ROOT dla lokalnego odwołania."""
    marker = "/media/"
    idx = stored.find(marker)
    if idx >= 0:
        return _media_root() / stored[idx + len(marker):]
    if not stored.startswith(("http://", "https://", "s3://")):
        return _media_root() / stored.lstrip("/")
    return None


def write_stored(
    ref: str, content: bytes, content_type: str, cache_control: str | None = None
) -> bool:
    """Zapisuje plik pod istniejącym odwołaniem (S3 albo lokalny MEDIA)."""
    parsed = parse_storage_ref(ref)
    if parsed is not None:
        return _upload_s3(parsed[1], content, content_type, cache_control) is not None
    dest = _local_path(ref)
    if dest is None:
        return False
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(content)
    return True


def download_stored(stored: str) -> bytes | None:
    """Pobiera zawartość pliku z S3 albo z lokalnego MEDIA (None, gdy się nie da)."""
    parsed = parse_storage_ref(stored)
    if parsed is not None:
        cfg = _s3_config()
        client = _s3_client(cfg) if cfg else None
        if client is None:
            return None
        try:
            return client.get_object(Bucket=parsed[0], Key=parsed[1])["Body"].read()
        except Exception:
            logger.warning("S3: nie udało się pobrać %s", stored, exc_info=True)
            return None
    path = _local_path(stored)
    return path.read_bytes() if path and path.is_file() else None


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
    """Usuwa obiekt z S3 albo plik lokalny."""
    if not stored:
        return True

    parsed = parse_storage_ref(stored)
    if parsed is not None:
        bucket, key = parsed
        cfg = _s3_config()
        if not cfg:
            return False
        client = _s3_client(cfg)
        if client is None:
            return False
        try:
            client.delete_object(Bucket=bucket, Key=key)
            return True
        except Exception:
            logger.warning("S3: nie udało się usunąć %s", key, exc_info=True)
            return False

    # lokalny MEDIA: pełny adres …/media/key albo sam względny
    media_marker = "/media/"
    idx = stored.find(media_marker)
    if idx >= 0:
        rel = stored[idx + len(media_marker) :]
    elif not stored.startswith(("http://", "https://", "s3://")):
        rel = stored.lstrip("/")
    else:
        return True

    dest = _media_root() / rel
    try:
        if dest.is_file():
            dest.unlink()
        return True
    except OSError:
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
    `url` to stałe odwołanie (s3://… albo publiczny /media/…), a nie tymczasowy link.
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
    storage_url = _upload_s3(key, content, content_type, cache_control)
    if not storage_url:
        dest = _media_root() / key
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(content)
        storage_url = f"{_public_base(request)}/{key}"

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
