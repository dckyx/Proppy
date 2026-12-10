"""robots.txt i sitemap.xml biura: jedna implementacja dla wszystkich biur, treść zależy od hosta."""

from __future__ import annotations

from xml.sax.saxutils import escape

from django.db import connection
from django.http import HttpResponse
from django.utils.text import slugify
from rest_framework.views import APIView

from apps.public.agencies.models import PlatformSettings
from apps.tenant.operations.notifications.client_mail import site_base_url
from apps.tenant.properties.models import Property
from apps.tenant.properties.public_views import public_statuses

# strony publiczne biura, które mają trafić do mapy strony (bez /ulubione, bo zależy od użytkownika)
STATIC_PATHS = ("/", "/oferty", "/zespol", "/o-nas", "/kontakt", "/prywatnosc", "/cookies")
# adresy, których wyszukiwarka nie może indeksować (panel CRM i API), niezależnie od szablonu
BLOCKED_PATHS = ("/crm", "/panel", "/app", "/api")
MAX_URLS = 50000

DEFAULT_ROBOTS_TEMPLATE = "User-agent: *\nAllow: /\n\nSitemap: {sitemap}\n"


def is_indexable(tenant) -> bool:
    """Biura demonstracyjne, zawieszone i usunięte nie są indeksowane."""
    return not (
        getattr(tenant, "is_demo", False)
        or getattr(tenant, "suspended_at", None)
        or getattr(tenant, "deleted_at", None)
    )


def property_slug(prop) -> str:
    """Taki sam slug jak w API publicznym (PropertyListSerializer.get_slug)."""
    return f"{slugify(prop.title) or 'oferta'}-{prop.pk}"


def render_robots(tenant, base_url: str) -> str:
    if not is_indexable(tenant):
        return "User-agent: *\nDisallow: /\n"
    template = PlatformSettings.get().robots_txt_template.strip() or DEFAULT_ROBOTS_TEMPLATE
    text = template.replace("{sitemap}", f"{base_url}/sitemap.xml").replace("{host}", base_url)
    if not text.endswith("\n"):
        text += "\n"
    # szablon superadmina nie może odsłonić panelu CRM
    missing = [p for p in BLOCKED_PATHS if f"Disallow: {p}" not in text]
    if missing:
        text += "\nUser-agent: *\n" + "".join(f"Disallow: {p}\n" for p in missing)
    return text


def render_sitemap(tenant, base_url: str) -> str:
    urls: list[str] = []
    if is_indexable(tenant):
        urls.extend(f"{base_url}{path}" if path != "/" else f"{base_url}/" for path in STATIC_PATHS)
        offers = Property.objects.filter(
            deleted_at__isnull=True, status__in=public_statuses()
        ).order_by("-id")[: MAX_URLS - len(urls)]
        urls.extend(f"{base_url}/oferty/{property_slug(p)}" for p in offers)
    body = "".join(f"<url><loc>{escape(u)}</loc></url>" for u in urls)
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
        f"{body}</urlset>\n"
    )


class RobotsPublicView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        text = render_robots(connection.tenant, site_base_url(request))
        return HttpResponse(text, content_type="text/plain; charset=utf-8")


class SitemapPublicView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        xml = render_sitemap(connection.tenant, site_base_url(request))
        return HttpResponse(xml, content_type="application/xml; charset=utf-8")
