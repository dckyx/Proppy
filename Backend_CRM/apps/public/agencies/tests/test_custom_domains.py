"""Testy własnych domen biur: przypisanie hosta, domena główna i link w mailu do klienta."""

from django.core.cache import cache
from django.utils import timezone
from django.test import RequestFactory, SimpleTestCase, override_settings
from django_tenants.test.cases import TenantTestCase

from Backend_CRM.tenant_host_middleware import TenantHostHeaderMiddleware
from apps.public.agencies import domains
from apps.public.agencies.models import Domain
from apps.tenant.operations.notifications.client_mail import site_base_url

ROOT = "test.com"


class HostHelpersTests(SimpleTestCase):
    @override_settings(PLATFORM_TENANT_ROOT=ROOT)
    def test_is_platform_host(self):
        self.assertTrue(domains.is_platform_host("biuro.test.com"))
        self.assertTrue(domains.is_platform_host("BIURO.test.com:3000"))
        self.assertTrue(domains.is_platform_host("test.com"))
        self.assertFalse(domains.is_platform_host("www.moje-biuro.pl"))
        # końcówka bez kropki to nie jest subdomena platformy
        self.assertFalse(domains.is_platform_host("fake-test.com"))


class CustomDomainTests(TenantTestCase):
    def setUp(self):
        # w TenantTestCase dekorator klasy nie działa, więc włączamy to ręcznie
        override = override_settings(PLATFORM_TENANT_ROOT=ROOT)
        override.enable()
        self.addCleanup(override.disable)
        cache.clear()
        self.custom = Domain.objects.create(
            domain="www.moje-biuro.pl", tenant=self.tenant, is_primary=False,
            verified_at=timezone.now(),
        )


    def test_primary_custom_domain_comes_first(self):
        Domain.objects.create(
            domain="oferty.inna.pl", tenant=self.tenant, is_primary=True, verified_at=timezone.now()
        )
        self.assertEqual(domains.canonical_domain(self.tenant), "oferty.inna.pl")


    def test_platform_host_for_custom_domain(self):
        mapped = domains.platform_host_for("WWW.moje-biuro.pl")
        self.assertTrue(mapped and mapped.endswith(".test.com"))

    def test_platform_host_for_unknown_domain(self):
        self.assertIsNone(domains.platform_host_for("obca-domena.pl"))

    def _run(self, forwarded):
        seen = {}

        def view(request):
            seen["host"] = request.META["HTTP_HOST"]
            seen["original"] = request.META.get("ORIGINAL_HOST")
            return None

        req = RequestFactory().get("/", HTTP_X_TENANT_HOST=forwarded)
        TenantHostHeaderMiddleware(view)(req)
        return seen

    def test_middleware_maps_custom_domain_to_platform_host(self):
        seen = self._run("www.moje-biuro.pl")
        self.assertTrue(seen["host"].endswith(".test.com"))
        self.assertEqual(seen["original"], "www.moje-biuro.pl")

    def test_middleware_leaves_unassigned_domain_alone(self):
        seen = self._run("obca-domena.pl")
        self.assertEqual(seen["host"], "obca-domena.pl")
        self.assertIsNone(seen["original"])


    def test_site_base_url_prefers_custom_domain(self):
        req = RequestFactory().get("/", HTTP_HOST="tenant.test.com")
        self.assertEqual(site_base_url(req), "https://www.moje-biuro.pl")

