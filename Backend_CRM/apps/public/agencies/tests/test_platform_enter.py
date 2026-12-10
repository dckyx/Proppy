"""Test wejścia operatora platformy do CRM biura: kod jednorazowy, krótkotrwały, bez sesji nie wydawany."""

import re

from django.core.cache import cache
from django.utils import timezone
from django_tenants.test.cases import TenantTestCase
from rest_framework.test import APIRequestFactory

from apps.public.agencies.models import Domain, PlatformAuditLog
from apps.public.agencies.platform_admin import agencies as pa_agencies
from apps.public.agencies.platform_admin import credentials
from apps.tenant.users.auth_views import PlatformEnterView


class PlatformEnterTests(TenantTestCase):
    def setUp(self):
        cache.clear()
        self.factory = APIRequestFactory()
        Domain.objects.get_or_create(
            domain="biuro-test.localhost", tenant=self.tenant, defaults={"is_primary": False}
        )

    def _issue(self, token=True):
        extra = {}
        if token:
            extra["HTTP_AUTHORIZATION"] = f"Bearer {credentials.issue_session()[0]}"
        request = self.factory.post("/", {}, format="json", **extra)
        return pa_agencies.AgencyEnterView.as_view()(request, pk=self.tenant.pk)

    def _redeem(self, code):
        request = self.factory.post("/", {"code": code}, format="json")
        return PlatformEnterView.as_view()(request)

    def _code(self, response):
        match = re.search(r"/crm/enter\?code=([\w-]+)$", response.data["url"])
        self.assertIsNotNone(match)
        return match.group(1)

    def test_requires_operator_session(self):
        self.assertEqual(self._issue(token=False).status_code, 403)

    def test_issue_and_redeem_once(self):
        response = self._issue()
        self.assertEqual(response.status_code, 200)
        code = self._code(response)
        self.assertTrue(PlatformAuditLog.objects.filter(action="agency_entered").exists())

        first = self._redeem(code)
        self.assertEqual(first.status_code, 200)
        self.assertIn("access", first.data)
        # drugi raz ten sam kod nie działa
        self.assertEqual(self._redeem(code).status_code, 403)

    def test_code_expires(self):
        code = self._code(self._issue())
        cache.delete(f"pa-enter:{code}")  # tak działa wygaśnięcie TTL w cache
        self.assertEqual(self._redeem(code).status_code, 403)
        self.assertEqual(pa_agencies.ENTER_TTL, 60)

    def test_unknown_code_rejected(self):
        self.assertEqual(self._redeem("nieistniejacy").status_code, 403)

    def test_code_for_other_schema_rejected(self):
        cache.set("pa-enter:abc", "inny_schemat", 60)
        self.assertEqual(self._redeem("abc").status_code, 403)

    def test_suspended_agency_gets_no_code(self):
        self.tenant.suspended_at = timezone.now()
        self.tenant.save()
        self.addCleanup(lambda: type(self.tenant).objects.filter(pk=self.tenant.pk).update(suspended_at=None))
        response = self._issue()
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.data["code"], "suspended")
