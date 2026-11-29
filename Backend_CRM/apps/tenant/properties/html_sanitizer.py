"""
Czyszczenie HTML opisu oferty po stronie serwera (biała lista znaczników).

Opis trafia na publiczną stronę biura, więc nie ufamy temu, co przysłał klient API.
Używamy prawdziwego parsera (html.parser), a każdy tekst i atrybut jest escapowany
przy ponownym składaniu; nie ma tu wyrażeń regularnych na znacznikach.
Zasady są takie same jak we froncie (lib/crm/sanitize-html.ts).
"""

from __future__ import annotations

import re
from html import escape
from html.parser import HTMLParser

ALLOWED_TAGS = frozenset(
    {"p", "br", "strong", "b", "em", "i", "u", "s", "strike", "h1", "h2", "h3",
     "ul", "ol", "li", "blockquote", "a", "hr", "span", "div"}
)
VOID_TAGS = frozenset({"br", "hr"})
# Zawartość tych znaczników znika razem ze znacznikiem (nie tylko jego otwarcie).
DROP_CONTENT = frozenset({"script", "style", "iframe", "object", "embed", "form", "svg", "math", "template", "noscript"})
ALLOWED_ALIGN = frozenset({"left", "center", "right", "justify"})
_HREF_OK = re.compile(r"^(https?://|mailto:|tel:)", re.I)
_ALIGN = re.compile(r"text-align\s*:\s*(left|center|right|justify)", re.I)
_TAG_LIKE = re.compile(r"</?[a-z][\s\S]*>", re.I)


def looks_like_html(value: str) -> bool:
    return bool(_TAG_LIKE.search(value or ""))


class _Cleaner(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.out: list[str] = []
        self.open: list[str] = []
        self.skip_depth = 0

    def handle_starttag(self, tag, attrs):
        tag = tag.lower()
        if tag in DROP_CONTENT:
            self.skip_depth += 1
            return
        if self.skip_depth or tag not in ALLOWED_TAGS:
            return
        name = "p" if tag == "div" else tag
        attributes = dict((k.lower(), v or "") for k, v in attrs)
        parts: list[str] = []
        align = _ALIGN.search(attributes.get("style", "")) or re.fullmatch(
            r"(left|center|right|justify)", attributes.get("align", "").strip(), re.I
        )
        if align:
            value = (align.group(1) if hasattr(align, "group") else "").lower()
            if value in ALLOWED_ALIGN:
                parts.append(f'style="text-align: {value}"')
        if name == "a":
            href = attributes.get("href", "").strip()
            if _HREF_OK.match(href):
                parts.append(f'href="{escape(href, quote=True)}"')
                parts.append('target="_blank"')
                parts.append('rel="noopener noreferrer nofollow"')
        self.out.append(f"<{name}{' ' + ' '.join(parts) if parts else ''}>")
        if name not in VOID_TAGS:
            self.open.append(name)

    def handle_startendtag(self, tag, attrs):
        tag = tag.lower()
        if tag in DROP_CONTENT:
            return
        self.handle_starttag(tag, attrs)
        if tag in ALLOWED_TAGS and tag not in VOID_TAGS:
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        tag = tag.lower()
        if tag in DROP_CONTENT:
            self.skip_depth = max(0, self.skip_depth - 1)
            return
        if self.skip_depth or tag not in ALLOWED_TAGS or tag in VOID_TAGS:
            return
        name = "p" if tag == "div" else tag
        if name in self.open:
            # Domykamy wszystko, co zostało otwarte w środku.
            while self.open:
                last = self.open.pop()
                self.out.append(f"</{last}>")
                if last == name:
                    break

    def handle_data(self, data):
        if not self.skip_depth:
            self.out.append(escape(data, quote=False))

    def close_all(self) -> str:
        while self.open:
            self.out.append(f"</{self.open.pop()}>")
        return "".join(self.out)


def sanitize_description(value: str) -> str:
    """HTML z listy dozwolonych znaczników; zwykły tekst zostaje bez zmian."""
    value = value or ""
    if not looks_like_html(value):
        return value
    cleaner = _Cleaner()
    cleaner.feed(value)
    cleaner.close()
    return cleaner.close_all().strip()
