"""
Testy bezpieczeństwa:
- macierz uprawnień: każdy endpoint /api/crm/ odrzuca żądania bez logowania,
- akcje administracyjne są niedostępne dla zwykłego agenta,
- czyszczenie HTML opisu, weryfikacja zawartości plików, adres klienta w limitach żądań.
"""

import re

from django.contrib.auth import get_user_model
from django.test import RequestFactory, SimpleTestCase, TestCase
from rest_framework.test import APIClient
from django.urls import URLPattern, URLResolver, get_resolver
from django_tenants.test.cases import TenantTestCase
from django_tenants.test.client import TenantClient

from Backend_CRM.ratelimit import client_ip
from apps.tenant.properties.html_sanitizer import sanitize_description
from apps.tenant.properties.storage import content_matches_extension
from apps.tenant.users.tokens import tokens_for

METHODS = ("get", "post", "put", "patch", "delete")


def _routes(patterns, prefix=""):
    for p in patterns:
        route = prefix + str(p.pattern)
        if isinstance(p, URLResolver):
            yield from _routes(p.url_patterns, route)
        elif isinstance(p, URLPattern):
            yield route


def _concrete(route: str) -> str:
    """Zamienia parametry trasy (<int:pk>, <str:x>) na przykładowe wartości."""
    route = re.sub(r"<int:[^>]+>", "1", route)
    route = re.sub(r"<(?:str|slug):[^>]+>", "x", route)
    route = re.sub(r"<[^>]+>", "1", route)
    return "/" + route


def crm_paths():
    resolver = get_resolver("Backend_CRM.urls_tenant")
    return sorted({_concrete(r) for r in _routes(resolver.url_patterns) if r.startswith("api/crm/")})


class PermissionMatrixTests(TenantTestCase):
    def setUp(self):
        User = get_user_model()
        self.admin = User.objects.create_user(
            username="adm", email="adm@t.pl", password="x", role="admin"
        )
        self.agent = User.objects.create_user(
            username="agt", email="agt@t.pl", password="x", role="user"
        )
        self.c = TenantClient(self.tenant)

    def _auth(self, user):
        return {"HTTP_AUTHORIZATION": f"Bearer {tokens_for(user).access_token}"}


    def test_every_crm_endpoint_requires_login(self):
        """Bez tokenu żaden endpoint CRM nie może zwrócić nic poza 401/403."""
        bad = []
        for path in crm_paths():
            for method in METHODS:
                response = getattr(self.c, method)(path, {}, content_type="application/json")
                if response.status_code not in (401, 403):
                    bad.append(f"{method.upper()} {path} -> {response.status_code}")
        self.assertEqual(bad, [], "Endpointy dostępne bez logowania:\n" + "\n".join(bad))


    def test_regular_agent_cannot_use_admin_actions(self):
        """Akcje administracyjne: agent dostaje 403, admin przechodzi dalej."""
        admin_only = [
            ("post", "/api/crm/users/invite/"),
            ("patch", "/api/crm/agency/settings/"),
            ("post", "/api/crm/agency/branding/"),
            ("post", "/api/crm/agency/rewatermark/"),
            ("get", "/api/crm/audit-logs/"),
            ("post", "/api/crm/deletion-requests/1/approve/"),
        ]
        problems = []
        for method, path in admin_only:
            as_agent = getattr(self.c, method)(path, {}, content_type="application/json", **self._auth(self.agent))
            if as_agent.status_code != 403:
                problems.append(f"agent {method.upper()} {path} -> {as_agent.status_code}")
        self.assertEqual(problems, [], "\n".join(problems))

    def test_token_issued_before_password_change_stops_working(self):
        """Zmiana hasła unieważnia wcześniej wydane tokeny (także w widokach CRM)."""
        token = f"Bearer {tokens_for(self.agent).access_token}"
        before = self.c.get("/api/crm/agents/", HTTP_AUTHORIZATION=token)
        self.assertEqual(before.status_code, 200)
        self.agent.set_password("nowe-haslo-123")
        self.agent.save()
        after = self.c.get("/api/crm/agents/", HTTP_AUTHORIZATION=token)
        self.assertIn(after.status_code, (401, 403))

    def test_agent_cannot_delete_or_change_role_of_other_users(self):
        other = get_user_model().objects.create_user(
            username="o", email="o@t.pl", password="x", role="user"
        )
        url = f"/api/crm/users/{other.pk}/"
        delete = self.c.delete(url, **self._auth(self.agent))
        patch = self.c.patch(url, {"role": "admin"}, content_type="application/json", **self._auth(self.agent))
        self.assertIn(delete.status_code, (403, 404))
        self.assertIn(patch.status_code, (403, 404))
        other.refresh_from_db()
        self.assertEqual(other.role, "user")


# Trasy panelu platformy dostępne bez sesji administratora (logowanie, rejestracja klucza)
PLATFORM_PUBLIC = {
    "/api/platform/admin/login/start/",
    "/api/platform/admin/login/enroll/",
    "/api/platform/admin/login/verify/",
}


class PlatformAdminMatrixTests(TestCase):
    """Wszystkie trasy /api/platform/admin/ poza logowaniem wymagają sesji administratora platformy."""

    def test_every_platform_admin_endpoint_requires_session(self):
        resolver = get_resolver("Backend_CRM.urls_public")
        paths = sorted(
            {_concrete(r) for r in _routes(resolver.url_patterns) if r.startswith("api/platform/admin/")}
            - PLATFORM_PUBLIC
        )
        self.assertGreater(len(paths), 20)
        client = APIClient()
        bad = []
        for path in paths:
            for method in METHODS:
                response = getattr(client, method)(path, {}, format="json")
                if response.status_code not in (401, 403):
                    bad.append(f"{method.upper()} {path} -> {response.status_code}")
        self.assertEqual(bad, [], "Trasy platformy dostępne bez sesji:\n" + "\n".join(bad))


class HtmlSanitizerTests(SimpleTestCase):
    def test_strips_scripts_handlers_and_unsafe_links(self):
        dirty = (
            '<p onclick="x()">Cześć</p><script>alert(1)</script>'
            '<img src=x onerror=alert(1)>'
            '<a href="javascript:alert(1)">zły</a>'
            '<a href="https://ok.pl" onclick="x()">dobry</a>'
            '<svg><script>alert(1)</script></svg><iframe src="//evil"></iframe>'
        )
        clean = sanitize_description(dirty)
        for needle in ("script", "onclick", "onerror", "javascript:", "<img", "<svg", "<iframe", "alert"):
            self.assertNotIn(needle, clean.lower())
        self.assertIn('href="https://ok.pl"', clean)
        self.assertIn("Cześć", clean)

    def test_known_bypass_attempts_are_neutralised(self):
        for payload in (
            "<scr<script>ipt>alert(1)</scr</script>ipt>",
            "<<script>script>alert(1)<</script>/script>",
            '<p style="background:url(javascript:alert(1))">x</p>',
            '<a href="  javascript:alert(1)">x</a>',
            '<a href="data:text/html,<script>alert(1)</script>">x</a>',
            "<p>x</p><!--<script>alert(1)</script>-->",
        ):
            clean = sanitize_description(payload).lower()
            self.assertNotIn("<script", clean, payload)
            self.assertNotIn("javascript:", clean, payload)
            self.assertNotIn("data:", clean, payload)
            self.assertNotRegex(clean, r"<[^>]*\bon\w+=", payload)

    def test_keeps_basic_formatting_and_plain_text(self):
        self.assertEqual(sanitize_description("<p><strong>a</strong> <em>b</em></p>"), "<p><strong>a</strong> <em>b</em></p>")
        self.assertEqual(sanitize_description("zwykły tekst z < i >"), "zwykły tekst z < i >")
        self.assertIn('style="text-align: center"', sanitize_description('<p style="text-align:center">x</p>'))


class UploadSignatureTests(SimpleTestCase):
    def test_signatures(self):
        self.assertTrue(content_matches_extension(".pdf", b"%PDF-1.7 ..."))
        self.assertTrue(content_matches_extension(".png", b"\x89PNG\r\n\x1a\n" + b"0" * 10))
        self.assertTrue(content_matches_extension(".jpg", b"\xff\xd8\xff\xe0" + b"0" * 10))
        self.assertTrue(content_matches_extension(".webp", b"RIFF\x00\x00\x00\x00WEBPVP8 "))
        self.assertTrue(content_matches_extension(".docx", b"PK\x03\x04" + b"0" * 10))

    def test_mismatched_or_dangerous_content_rejected(self):
        self.assertFalse(content_matches_extension(".pdf", b"<html><script>alert(1)</script>"))
        self.assertFalse(content_matches_extension(".png", b"%PDF-1.7"))
        self.assertFalse(content_matches_extension(".jpg", b"<svg onload=alert(1)>"))
        self.assertFalse(content_matches_extension(".webp", b"RIFF\x00\x00\x00\x00WAVE"))
        self.assertFalse(content_matches_extension(".svg", b"<svg></svg>"))
        self.assertFalse(content_matches_extension(".exe", b"MZ"))


class ClientIpTests(SimpleTestCase):
    def _req(self, **meta):
        return RequestFactory().get("/", **meta)

    def test_forwarded_for_is_ignored(self):
        request = self._req(HTTP_X_FORWARDED_FOR="6.6.6.6, 1.1.1.1", REMOTE_ADDR="10.0.0.5")
        self.assertEqual(client_ip(request), "10.0.0.5")

    def test_client_ip_header_from_frontend_is_used(self):
        request = self._req(HTTP_X_CLIENT_IP="203.0.113.9", REMOTE_ADDR="10.0.0.5")
        self.assertEqual(client_ip(request), "203.0.113.9")


