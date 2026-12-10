"""Weryfikacja własności domeny klienta (rekord TXT): niepotwierdzona domena nie publikuje strony."""

from unittest import mock

from django.core.cache import cache
from django.test import RequestFactory, override_settings
from django.utils import timezone
from django_tenants.test.cases import TenantTestCase

from apps.public.agencies import domains
from apps.public.agencies.models import Domain
from Backend_CRM.tenant_host_middleware import TenantHostHeaderMiddleware

ROOT = "test.com"
HOST = "www.moje-biuro.pl"


class DomainVerificationTests(TenantTestCase):
    def setUp(self):
        override = override_settings(PLATFORM_TENANT_ROOT=ROOT)
        override.enable()
        self.addCleanup(override.disable)
        cache.clear()
        self.domain = Domain.objects.create(domain=HOST, tenant=self.tenant, is_primary=False)

    def _txt(self, values):
        return mock.patch.object(domains, "lookup_txt", return_value=values)

    def test_new_domain_gets_token_and_is_unverified(self):
        self.assertIsNone(self.domain.verified_at)
        self.assertEqual(len(self.domain.verification_token), 32)
        record = domains.verification_record(self.domain)
        self.assertEqual(record["name"], f"_proppy-verify.{HOST}")
        self.assertEqual(record["value"], f"proppy-verify={self.domain.verification_token}")

    def test_unverified_domain_is_not_published(self):
        self.assertEqual(domains.custom_domains(self.tenant), [])
        self.assertIsNone(domains.canonical_domain(self.tenant))
        self.assertIsNone(domains.platform_host_for(HOST))
        self.assertEqual(domains.custom_domains(self.tenant, include_unverified=True), [HOST])

    def test_middleware_does_not_serve_unverified_domain(self):
        seen = {}
        req = RequestFactory().get("/", HTTP_X_TENANT_HOST=HOST)
        TenantHostHeaderMiddleware(lambda r: seen.update(host=r.META["HTTP_HOST"]))(req)
        self.assertEqual(seen["host"], HOST)  # bez mapowania na host platformy

    def test_verify_with_correct_txt_publishes_domain(self):
        value = f"proppy-verify={self.domain.verification_token}"
        with self._txt(["v=spf1 -all", value]):
            ok, _ = domains.verify_domain(self.domain)
        self.assertTrue(ok)
        self.domain.refresh_from_db()
        self.assertIsNotNone(self.domain.verified_at)
        self.assertEqual(domains.custom_domains(self.tenant), [HOST])
        self.assertTrue(domains.platform_host_for(HOST).endswith(".test.com"))

    def test_verify_clears_cached_negative_host_mapping(self):
        self.assertIsNone(domains.platform_host_for(HOST))  # wynik trafia do cache
        with self._txt([f"proppy-verify={self.domain.verification_token}"]):
            domains.verify_domain(self.domain)
        self.assertIsNotNone(domains.platform_host_for(HOST))

    def test_verify_fails_for_missing_or_foreign_token(self):
        for found in ([], ["proppy-verify=cudzy-token"]):
            with self._txt(found):
                ok, message = domains.verify_domain(self.domain)
            self.assertFalse(ok)
            self.assertIn("_proppy-verify", message)
        self.domain.refresh_from_db()
        self.assertIsNone(self.domain.verified_at)

    def test_verify_reports_dns_error_without_publishing(self):
        with mock.patch.object(domains, "lookup_txt", side_effect=OSError("brak sieci")):
            ok, message = domains.verify_domain(self.domain)
        self.assertFalse(ok)
        self.assertIn("DNS", message)
        self.domain.refresh_from_db()
        self.assertIsNone(self.domain.verified_at)

    def test_platform_subdomain_never_needs_verification(self):
        own = Domain.objects.create(domain=f"abc.{ROOT}", tenant=self.tenant, is_primary=False)
        ok, _ = domains.verify_domain(own)
        self.assertTrue(ok)
        self.assertTrue(domains.platform_host_for(f"abc.{ROOT}").endswith(f".{ROOT}"))

    def test_already_verified_domain_is_not_rechecked(self):
        self.domain.verified_at = timezone.now()
        self.domain.save(update_fields=["verified_at"])
        with mock.patch.object(domains, "lookup_txt", side_effect=AssertionError("nie powinno być wywołane")):
            ok, _ = domains.verify_domain(self.domain)
        self.assertTrue(ok)
