"""Obróbka zdjęć z galerii przy wgrywaniu: zamiana na SDR/sRGB i mniejsze warianty WebP."""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from io import BytesIO

from PIL import Image, ImageCms, ImageOps

logger = logging.getLogger(__name__)

# format rozpoznany przez Pillow i odpowiadający mu typ MIME
FORMAT_TO_MIME = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}

VARIANT_WIDTHS = (480, 960, 1600)  # szerokości wariantów WebP w pikselach
ORIGINAL_MAX_EDGE = 2400           # dłuższy bok zapisanego oryginału
ORIGINAL_JPEG_QUALITY = 85
VARIANT_WEBP_QUALITY = 80


@dataclass
class OptimizedImage:
    content: bytes
    mime: str
    # słownik: szerokość -> bajty WebP
    variants: dict[int, bytes] = field(default_factory=dict)


def _to_srgb(img: Image.Image) -> Image.Image:
    """Zamienia kolory z wbudowanego profilu ICC (np. Display P3) na sRGB."""
    icc = img.info.get("icc_profile")
    if not icc:
        return img
    try:
        source = ImageCms.ImageCmsProfile(BytesIO(icc))
        target = ImageCms.createProfile("sRGB")
        mode = "RGBA" if "A" in img.getbands() else "RGB"
        return ImageCms.profileToProfile(
            img.convert(mode), source, target, outputMode=mode
        )
    except Exception:  # noqa: BLE001 — uszkodzony profil: zostaw kolory bez zmian
        logger.warning("Nie udało się przeliczyć profilu ICC na sRGB", exc_info=True)
        return img


def _load_standard(content: bytes) -> tuple[Image.Image, str] | None:
    """Wczytuje zdjęcie jako SDR/sRGB, a gdy to nie jest obsługiwany obraz, zwraca None."""
    try:
        img = Image.open(BytesIO(content))
        fmt = img.format
        img.load()
    except Exception:  # noqa: BLE001 — walidację typu robi wywołujący
        return None
    # MPO to JPEG z kilkoma obrazami w jednym pliku, tak telefony zapisują HDR
    if fmt == "MPO":
        fmt = "JPEG"
    if fmt not in FORMAT_TO_MIME:
        return None

    img = ImageOps.exif_transpose(img)  # obrót wg EXIF, zanim metadane znikną
    img = _to_srgb(img)
    # obrazy 16-bitowe i zmiennoprzecinkowe zamieniamy na zwykły 8-bitowy RGB
    if img.mode not in ("RGB", "RGBA", "L", "LA", "P"):
        img = img.convert("RGB")
    return img, fmt


def _encode_original(img: Image.Image, fmt: str) -> bytes:
    buffer = BytesIO()
    if fmt == "PNG":
        img.save(buffer, "PNG", optimize=True)
    elif fmt == "WEBP":
        img.save(buffer, "WEBP", quality=ORIGINAL_JPEG_QUALITY)
    else:
        img.convert("RGB").save(
            buffer, "JPEG", quality=ORIGINAL_JPEG_QUALITY, optimize=True, progressive=True
        )
    return buffer.getvalue()


def _make_variants(img: Image.Image) -> dict[int, bytes]:
    """Robi warianty WebP o podanych szerokościach (zdjęcia nigdy nie powiększamy)."""
    variants: dict[int, bytes] = {}
    for width in VARIANT_WIDTHS:
        if width >= img.width:
            continue
        height = max(1, round(img.height * width / img.width))
        resized = img.resize((width, height), Image.Resampling.LANCZOS)
        if resized.mode not in ("RGB", "RGBA"):
            resized = resized.convert("RGBA" if "A" in resized.getbands() else "RGB")
        buffer = BytesIO()
        resized.save(buffer, "WEBP", quality=VARIANT_WEBP_QUALITY, method=4)
        variants[width] = buffer.getvalue()
    return variants


def optimize_gallery_image(content: bytes, mime: str) -> OptimizedImage:
    """Przetwarza zdjęcie wgrywane do galerii: SDR/sRGB, oryginał do 2400 px i warianty WebP."""
    loaded = _load_standard(content)
    if loaded is None:
        return OptimizedImage(content=content, mime=mime)

    img, fmt = loaded
    if max(img.size) > ORIGINAL_MAX_EDGE:
        img.thumbnail((ORIGINAL_MAX_EDGE, ORIGINAL_MAX_EDGE), Image.Resampling.LANCZOS)

    return OptimizedImage(
        content=_encode_original(img, fmt),
        mime=FORMAT_TO_MIME[fmt],
        variants=_make_variants(img),
    )


def build_variants(content: bytes) -> dict[int, bytes]:
    """Robi te same warianty WebP dla istniejącego zdjęcia (oryginału nie nadpisujemy)."""
    loaded = _load_standard(content)
    return _make_variants(loaded[0]) if loaded else {}
