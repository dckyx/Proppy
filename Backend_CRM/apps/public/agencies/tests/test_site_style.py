"""Walidacja stylu wizytówki zapisywanego w theme_settings."""

from django.test import SimpleTestCase

from apps.public.agencies.site_config.branding import SITE_STYLES, valid_site_style


class SiteStyleTests(SimpleTestCase):
    def test_known_styles_are_accepted(self):
        self.assertEqual(len(SITE_STYLES), 4)
        for style in SITE_STYLES:
            self.assertTrue(valid_site_style(style))

    def test_empty_means_default(self):
        self.assertTrue(valid_site_style(None))
        self.assertTrue(valid_site_style(""))

    def test_unknown_style_is_rejected(self):
        self.assertFalse(valid_site_style("neon"))
        self.assertFalse(valid_site_style(["classic"]))
