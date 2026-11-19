"""
Obróbka zdjęć galerii przy wgrywaniu.

1. Normalizacja do standardowego zakresu dynamicznego (SDR, sRGB). Zdjęcia HDR
   (np. „Ultra HDR” JPEG z telefonów, z dołączoną mapą jasności) na ekranach HDR
   świecą jaśniej niż reszta strony. Zapisujemy je od nowa jako zwykły 8-bitowy
   obraz sRGB — mapa HDR, szeroki gamut i metadane EXIF (w tym GPS) znikają.
2. Optymalizacja rozmiaru. Zdjęcia z telefonu mają po kilka MB, a na stronie
   pokazują się w kilkuset pikselach. Oryginał ograniczamy do 2400 px, a do tego
   generujemy lekkie warianty WebP (480 / 960 / 1600 px), z których korzysta
   przeglądarka dzięki `srcset`.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from io import BytesIO

from PIL import Image, ImageCms, ImageOps

logger = logging.getLogger(__name__)

# Format wykryty przez Pillow -> typ MIME. Inne formaty (np. GIF) zostają bez zmian.
FORMAT_TO_MIME = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}

VARIANT_WIDTHS = (480, 960, 1600)  # szerokości wariantów WebP w pikselach
ORIGINAL_MAX_EDGE = 2400           # dłuższy bok zapisanego oryginału
ORIGINAL_JPEG_QUALITY = 85
VARIANT_WEBP_QUALITY = 80


@dataclass
class OptimizedImage:
    content: bytes
    mime: str
    # szerokość -> bajty WebP; pusta, gdy zdjęcia nie da się przetworzyć (np. GIF)
    variants: dict[int, bytes] = field(default_factory=dict)


def _to_srgb(img: Image.Image) -> Image.Image:
    """Przelicza kolory z wbudowanego profilu ICC (np. Display P3) na sRGB."""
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
    """Wczytuje zdjęcie jako obraz SDR/sRGB. None, gdy to nie jest obsługiwany obraz."""
    try:
        img = Image.open(BytesIO(content))
        fmt = img.format
        img.load()
    except Exception:  # noqa: BLE001 — walidację typu robi wywołujący
        return None
    # MPO to JPEG z kilkoma obrazami w jednym pliku — tak zapisują HDR telefony
    # (obraz główny + mapa jasności). Pillow wczytuje obraz główny, więc to zwykły JPEG.
    if fmt == "MPO":
        fmt = "JPEG"
    if fmt not in FORMAT_TO_MIME:
        return None

    img = ImageOps.exif_transpose(img)  # obrót wg EXIF, zanim metadane znikną
    img = _to_srgb(img)
    # 16-bitowe / zmiennoprzecinkowe obrazy -> zwykły 8-bitowy RGB.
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
    """Warianty WebP o zadanych szerokościach; nigdy nie powiększamy zdjęcia."""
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
    """
    Zdjęcie wgrywane do galerii: SDR/sRGB, oryginał do 2400 px i warianty WebP.
    Pliki, których nie da się odczytać jako obraz (lub GIF-y), wracają bez zmian.
    """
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
    """Te same warianty WebP dla istniejącego zdjęcia (oryginału nie przepisujemy)."""
    loaded = _load_standard(content)
    return _make_variants(loaded[0]) if loaded else {}
