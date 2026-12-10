"""Panel superadmina: dodanie domeny klienta, weryfikacja TXT, domena główna i wspólny szablon robots.txt."""

from unittest import mock

from django.core.cache import cache
from django.test import override_settings
from django_tenants.test.cases import TenantTestCase
from rest_framework.test import APIRequestFactory

from apps.public.agencies import domains
from apps.public.agencies.models import Domain, PlatformAuditLog, PlatformSettings
from apps.public.agencies.platform_admin import agencies as pa
from apps.public.agencies.platform_admin import credentials

HOST = "moje-biuro.pl"


class PlatformDomainTests(TenantTestCase):
    def setUp(self):
        override = override_settings(PLATFORM_TENANT_ROOT="test.com")
        override.enable()
        self.addCleanup(override.disable)
        cache.clear()
        self.factory = APIRequestFactory()
        self.auth = {"HTTP_AUTHORIZATION": f"Bearer {credentials.issue_session()[0]}"}

    def _call(self, view, method, data=None, **kwargs):
        request = getattr(self.factory, method)("/", data or {}, format="json", **self.auth)
        return view.as_view()(request, **kwargs)

    def _add(self, **data):
        return self._call(pa.DomainListView, "post", {"domain": HOST, **data}, pk=self.tenant.pk)

    def _row(self):
        return Domain.objects.get(domain=HOST)

    def test_added_custom_domain_is_unverified_and_never_primary(self):
        response = self._add(is_primary=True)
        self.assertEqual(response.status_code, 201)
        self.assertFalse(self._row().is_primary)
        row = next(d for d in response.data["domains"] if d["domain"] == HOST)
        self.assertFalse(row["verified"])
        self.assertEqual(row["verification"]["name"], f"_proppy-verify.{HOST}")
        self.assertTrue(row["verification"]["value"].startswith("proppy-verify="))
        self.assertIsNone(domains.platform_host_for(HOST))

    def test_unverified_domain_cannot_be_made_primary(self):
        self._add()
        response = self._call(
            pa.DomainDetailView, "patch", pk=self.tenant.pk, domain_id=self._row().pk
        )
        self.assertEqual(response.status_code, 400)
        self.assertFalse(self._row().is_primary)

    def test_verify_view_publishes_domain_and_audits(self):
        self._add()
        value = f"proppy-verify={self._row().verification_token}"
        with mock.patch.object(domains, "lookup_txt", return_value=[value]):
            response = self._call(
                pa.DomainVerifyView, "post", pk=self.tenant.pk, domain_id=self._row().pk
            )
        self.assertEqual(response.status_code, 200)
        self.assertIsNotNone(self._row().verified_at)
        row = next(d for d in response.data["domains"] if d["domain"] == HOST)
        self.assertTrue(row["verified"])
        self.assertIsNone(row["verification"])
        self.assertTrue(PlatformAuditLog.objects.filter(action="domain_verified").exists())
        # po potwierdzeniu można ją ustawić jako główną
        patched = self._call(
            pa.DomainDetailView, "patch", pk=self.tenant.pk, domain_id=self._row().pk
        )
        self.assertEqual(patched.status_code, 200)
        self.assertTrue(self._row().is_primary)

    def test_verify_view_rejects_missing_record(self):
        self._add()
        with mock.patch.object(domains, "lookup_txt", return_value=[]):
            response = self._call(
                pa.DomainVerifyView, "post", pk=self.tenant.pk, domain_id=self._row().pk
            )
        self.assertEqual(response.status_code, 400)
        self.assertIn(f"_proppy-verify.{HOST}", response.data["detail"])
        self.assertIsNone(self._row().verified_at)

    def test_verify_requires_operator_session(self):
        self._add()
        request = self.factory.post("/", {}, format="json")
        response = pa.DomainVerifyView.as_view()(request, pk=self.tenant.pk, domain_id=self._row().pk)
        self.assertEqual(response.status_code, 403)

    def test_robots_template_is_saved_and_limited(self):
        ok = self._call(pa.SettingsView, "put", {"robots_txt_template": "User-agent: *\nAllow: /\n"})
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(PlatformSettings.get().robots_txt_template, "User-agent: *\nAllow: /\n")
        too_long = self._call(pa.SettingsView, "put", {"robots_txt_template": "x" * 4001})
        self.assertEqual(too_long.status_code, 400)
