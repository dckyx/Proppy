"""Zapytania do usług zewnętrznych identyfikują aplikację (nazwa i kontakt), a nie udają przeglądarki."""

from django.conf import settings
from django.test import SimpleTestCase

from apps.tenant.operations.valuation import rcn


class OutboundUserAgentTests(SimpleTestCase):
    def test_default_user_agent_names_app_and_contact(self):
        self.assertIn("Proppy", settings.OUTBOUND_USER_AGENT)
        self.assertIn("kontakt@proppy-crm.tech", settings.OUTBOUND_USER_AGENT)
        self.assertNotIn("Mozilla", settings.OUTBOUND_USER_AGENT)

    def test_geoportal_requests_use_it(self):
        self.assertEqual(rcn.HEADERS["User-Agent"], settings.OUTBOUND_USER_AGENT)

    def test_geocoder_uses_it(self):
        self.assertEqual(rcn.geolocator.headers["User-Agent"], settings.OUTBOUND_USER_AGENT)
