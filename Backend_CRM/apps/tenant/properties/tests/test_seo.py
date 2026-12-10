"""robots.txt i sitemap.xml biura: zawartość per host, noindex dla demo i zawieszonych, panel CRM zablokowany."""

from decimal import Decimal

from django.db import connection
from django.test import override_settings
from django.utils import timezone
from django_tenants.test.cases import TenantTestCase
from django_tenants.test.client import TenantClient

from apps.public.agencies.models import Domain, PlatformSettings
from apps.tenant.crm.models import Client
from apps.tenant.properties.models import Property
from apps.tenant.properties.seo_views import property_slug
from apps.tenant.users.models import User


class SeoEndpointsTests(TenantTestCase):
    def setUp(self):
        override = override_settings(PLATFORM_TENANT_ROOT="test.com")
        override.enable()
        self.addCleanup(override.disable)
        connection.set_tenant(self.tenant)
        self.http = TenantClient(self.tenant)
        agent = User.objects.create_user(username="a", email="a@a.pl", password="x", role="admin")
        owner = Client.objects.create(first_name="Jan", last_name="K")
        base = dict(
            owner=owner, agent=agent, property_type="flat", transaction_type="sale",
            description="x", area=Decimal(50), price=Decimal(1), price_pln_calculated=Decimal(1),
        )
        self.active = Property.objects.create(status="active", title="Słoneczne mieszkanie", **base)
        self.hidden = Property.objects.create(status="draft", title="Roboczy szkic", **base)
        self.deleted = Property.objects.create(
            status="active", title="Usunięta", deleted_at=timezone.now(), **base
        )

    def _set(self, **fields):
        for key, value in fields.items():
            setattr(self.tenant, key, value)
        self.tenant.save()

    def _robots(self):
        return self.http.get("/api/public/robots.txt")

    def _sitemap(self):
        return self.http.get("/api/public/sitemap.xml").content.decode()

    def test_robots_allows_site_blocks_crm_and_points_to_sitemap(self):
        resp = self._robots()
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp["Content-Type"].startswith("text/plain"))
        text = resp.content.decode()
        self.assertIn("Allow: /", text)
        for path in ("/crm", "/panel", "/app", "/api"):
            self.assertIn(f"Disallow: {path}", text)
        self.assertRegex(text, r"Sitemap: https?://\S+/sitemap\.xml")

    def test_demo_office_is_not_indexable(self):
        self._set(is_demo=True)
        self.assertEqual(self._robots().content.decode(), "User-agent: *\nDisallow: /\n")
        self.assertNotIn("<loc>", self._sitemap())

    def test_suspended_office_is_not_indexable(self):
        self._set(suspended_at=timezone.now())
        from apps.tenant.properties.seo_views import render_robots, render_sitemap

        self.assertEqual(render_robots(self.tenant, "https://x.pl"), "User-agent: *\nDisallow: /\n")
        self.assertNotIn("<loc>", render_sitemap(self.tenant, "https://x.pl"))

    def test_sitemap_lists_pages_and_only_public_offers(self):
        xml = self._sitemap()
        self.assertIn("<loc>", xml)
        self.assertIn("/oferty</loc>", xml)
        self.assertIn(f"/oferty/{property_slug(self.active)}</loc>", xml)
        self.assertNotIn(property_slug(self.hidden), xml)
        self.assertNotIn(property_slug(self.deleted), xml)
        self.assertNotIn("/crm", xml)

    def test_sitemap_slug_matches_public_api_slug(self):
        data = self.http.get("/api/public/properties/").json()
        items = data["results"] if isinstance(data, dict) else data
        slugs = {i["slug"] for i in items}
        self.assertIn(property_slug(self.active), slugs)

    def test_verified_custom_domain_becomes_base_url(self):
        Domain.objects.create(
            domain="www.moje-biuro.pl", tenant=self.tenant, is_primary=False, verified_at=timezone.now()
        )
        self.assertIn("https://www.moje-biuro.pl/oferty/", self._sitemap())
        self.assertIn("Sitemap: https://www.moje-biuro.pl/sitemap.xml", self._robots().content.decode())

    def test_unverified_custom_domain_is_not_used(self):
        Domain.objects.create(domain="www.moje-biuro.pl", tenant=self.tenant, is_primary=False)
        resp = self.http.get("/api/public/sitemap.xml")
        self.assertEqual(resp.status_code, 200)
        self.assertIn("<loc>", resp.content.decode())
        self.assertNotIn("moje-biuro.pl", resp.content.decode())

    def test_global_template_applies_but_cannot_expose_crm(self):
        cfg = PlatformSettings.get()
        cfg.robots_txt_template = "User-agent: *\nAllow: /\nCrawl-delay: 5\nSitemap: {sitemap}\n"
        cfg.save()
        text = self._robots().content.decode()
        self.assertIn("Crawl-delay: 5", text)
        self.assertIn("Disallow: /crm", text)  # dopisane, bo szablon go nie zawierał

    def test_endpoints_are_public_without_login(self):
        self.assertEqual(self._robots().status_code, 200)
        self.assertEqual(self.http.get("/api/public/sitemap.xml").status_code, 200)
