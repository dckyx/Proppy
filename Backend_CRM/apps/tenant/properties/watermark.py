"""
Znak wodny na zdjęciach ofert.

Oryginał (bez znaku) zostaje na S3 bez zmian; obok powstaje kopia ze znakiem
(`watermark_url`) i jej lekkie warianty WebP. Strona publiczna pokazuje kopię
ze znakiem, CRM - zawsze oryginał.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from apps.tenant.properties.images import (
    FORMAT_TO_MIME,
    _encode_original,
    _load_standard,
    _make_variants,
)

logger = logging.getLogger(__name__)

_FONT_FILES = (
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf",
    "/Library/Fonts/Arial Bold.ttf",
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
)
MARGIN = 0.03  # odstęp znaku od krawędzi (część szerokości zdjęcia)


@dataclass
class WatermarkedImage:
    content: bytes
    mime: str
    variants: dict[int, bytes] = field(default_factory=dict)


def _font(size: int) -> ImageFont.ImageFont:
    for path in _FONT_FILES:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default(size=size)


def _text_layer(text: str, target_width: int) -> Image.Image:
    """Biały napis z delikatnym cieniem, tak dobrany, by miał `target_width` px."""
    probe = ImageDraw.Draw(Image.new("L", (1, 1)))
    size = 40
    left, top, right, bottom = probe.textbbox((0, 0), text, font=_font(size))
    width = max(1, right - left)
    size = max(10, int(size * target_width / width))
    font = _font(size)
    left, top, right, bottom = probe.textbbox((0, 0), text, font=font)
    pad = max(2, size // 8)
    layer = Image.new("RGBA", (right - left + pad * 2, bottom - top + pad * 2), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    offset = max(1, size // 18)
    draw.text((pad - left + offset, pad - top + offset), text, font=font, fill=(0, 0, 0, 150))
    draw.text((pad - left, pad - top), text, font=font, fill=(255, 255, 255, 255))
    return layer


def _logo_layer(logo_bytes: bytes, target_width: int) -> Image.Image | None:
    try:
        logo = Image.open(BytesIO(logo_bytes)).convert("RGBA")
    except Exception:  # noqa: BLE001 - uszkodzone logo: zdjęcie bez znaku
        logger.warning("Nie udało się wczytać logo do znaku wodnego", exc_info=True)
        return None
    height = max(1, round(logo.height * target_width / logo.width))
    return logo.resize((max(1, target_width), height), Image.Resampling.LANCZOS)


def _with_opacity(layer: Image.Image, opacity: int) -> Image.Image:
    alpha = layer.getchannel("A").point(lambda v: int(v * opacity / 100))
    layer = layer.copy()
    layer.putalpha(alpha)
    return layer


def _anchor(position: str, base: tuple[int, int], mark: tuple[int, int]) -> tuple[int, int]:
    bw, bh = base
    mw, mh = mark
    m = int(bw * MARGIN)
    return {
        "top_left": (m, m),
        "top_right": (bw - mw - m, m),
        "bottom_left": (m, bh - mh - m),
        "bottom_right": (bw - mw - m, bh - mh - m),
        "center": ((bw - mw) // 2, (bh - mh) // 2),
    }.get(position, (bw - mw - m, bh - mh - m))


def _tile(base: Image.Image, mark: Image.Image) -> Image.Image:
    """Powtarzany, lekko obrócony znak na całym zdjęciu (trudny do przycięcia)."""
    rotated = mark.rotate(30, expand=True, resample=Image.Resampling.BICUBIC)
    step_x = int(rotated.width * 1.6)
    step_y = int(rotated.height * 2.2)
    layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
    for row, y in enumerate(range(-rotated.height, base.height + rotated.height, step_y)):
        shift = step_x // 2 if row % 2 else 0
        for x in range(-rotated.width + shift, base.width + rotated.width, step_x):
            _paste_clipped(layer, rotated, x, y)
    return Image.alpha_composite(base, layer)


def _paste_clipped(layer: Image.Image, mark: Image.Image, x: int, y: int) -> None:
    """alpha_composite nie przyjmuje ujemnych współrzędnych - tniemy znak ręcznie."""
    sx, sy = max(0, -x), max(0, -y)
    dx, dy = max(0, x), max(0, y)
    w = min(mark.width - sx, layer.width - dx)
    h = min(mark.height - sy, layer.height - dy)
    if w <= 0 or h <= 0:
        return
    layer.alpha_composite(mark.crop((sx, sy, sx + w, sy + h)), (dx, dy))


def apply_watermark(img: Image.Image, wm: dict, logo_bytes: bytes | None) -> Image.Image | None:
    """Zwraca obraz ze znakiem albo None, gdy znaku nie da się zbudować (np. brak logo)."""
    tiled = wm.get("position") == "tiled"
    width_pct = wm.get("size", 18) * (0.6 if tiled else 1)
    target = max(8, int(img.width * width_pct / 100))

    if wm.get("kind") in ("logo", "image"):
        if not logo_bytes:
            return None
        mark = _logo_layer(logo_bytes, target)
    else:
        text = (wm.get("text") or "").strip()
        if not text:
            return None
        mark = _text_layer(text, target)
    if mark is None:
        return None

    mark = _with_opacity(mark, int(wm.get("opacity", 55)))
    base = img.convert("RGBA")
    if tiled:
        return _tile(base, mark)
    base.alpha_composite(mark, _anchor(wm.get("position", "bottom_right"), base.size, mark.size))
    return base


def build_watermarked(
    content: bytes, wm: dict, logo_bytes: bytes | None
) -> WatermarkedImage | None:
    """Kopia ze znakiem (+ warianty WebP) z już zoptymalizowanego oryginału."""
    loaded = _load_standard(content)
    if loaded is None:
        return None  # np. GIF - bez znaku
    img, fmt = loaded
    marked = apply_watermark(img, wm, logo_bytes)
    if marked is None:
        return None
    rgb = marked.convert("RGB") if fmt != "PNG" else marked
    return WatermarkedImage(
        content=_encode_original(rgb, fmt),
        mime=FORMAT_TO_MIME[fmt],
        variants=_make_variants(rgb),
    )


def remove_white_background(content: bytes, threshold: int = 238) -> bytes:
    """
    Usuwa jasne tło logo (zostaje PNG z przezroczystością).

    Przezroczyste staje się tylko tło połączone z krawędzią obrazu, więc białe
    elementy wewnątrz logo (np. litery w kółku) zostają. Brzeg dostaje miękkie
    przejście, żeby wokół znaku nie został jasny obrys.
    """
    import numpy as np
    from PIL import ImageFilter

    img = Image.open(BytesIO(content)).convert("RGBA")
    arr = np.array(img)
    near_white = (arr[..., :3].min(axis=2) >= threshold) | (arr[..., 3] < 8)

    # Tło = jasne piksele połączone z krawędzią (zalewanie od krawędzi).
    mask = Image.fromarray(np.where(near_white, 255, 0).astype(np.uint8), "L").copy()  # zapisywalna kopia
    h, w = near_white.shape
    seeds = (
        [(x, 0) for x in range(w)] + [(x, h - 1) for x in range(w)]
        + [(0, y) for y in range(h)] + [(w - 1, y) for y in range(h)]
    )
    for seed in seeds:
        if mask.getpixel(seed) == 255:
            ImageDraw.floodfill(mask, seed, 128)
    background = np.array(mask) == 128

    alpha = arr[..., 3].astype(np.float32)
    alpha[background] = 0
    # Miękki brzeg: piksele tuż przy tle, które są jasne, tracą część krycia.
    grown = np.array(
        Image.fromarray((background * 255).astype(np.uint8), "L").filter(ImageFilter.MaxFilter(5))
    ) > 0
    ring = grown & ~background
    lightness = arr[..., :3].min(axis=2).astype(np.float32)
    fade = np.clip((255 - lightness) / (255 - 190), 0, 1)
    alpha[ring] = alpha[ring] * fade[ring]
    arr[..., 3] = alpha.astype(np.uint8)

    out = BytesIO()
    Image.fromarray(arr, "RGBA").save(out, "PNG", optimize=True)
    return out.getvalue()


def watermark_active(wm: dict | None) -> bool:
    return bool(wm and wm.get("enabled"))
