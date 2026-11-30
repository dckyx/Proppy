"""Test logowania do panelu platformy: 3 nieudane próby blokują dostęp na 15 minut."""

from unittest import mock

from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from apps.public.agencies.models import PlatformAdmin
from apps.public.agencies.platform_admin import lockout

URL = "/api/platform/admin/login/start/"


class AdminLoginLockoutTests(TestCase):
    def setUp(self):
        cache.clear()
        admin = PlatformAdmin(username="root")
        admin.set_password("DobreHaslo-123")
        admin.save()
        self.c = APIClient()

    def login(self, password, username="root", ip="1.2.3.4"):
        return self.c.post(URL, {"username": username, "password": password}, format="json", HTTP_X_CLIENT_IP=ip)

    def test_third_failure_locks_access(self):
        first = self.login("zle")
        self.assertEqual(first.status_code, 401)
        self.assertIn("2", first.data["detail"])
        self.assertEqual(self.login("zle").status_code, 401)
        third = self.login("zle")
        self.assertEqual(third.status_code, 429)
        self.assertGreater(third.data["retry_after"], 14 * 60)

    def test_correct_password_rejected_while_locked(self):
        for _ in range(3):
            self.login("zle")
        self.assertEqual(self.login("DobreHaslo-123").status_code, 429)

    def test_lock_expires_after_15_minutes(self):
        for _ in range(3):
            self.login("zle")
        with mock.patch.object(lockout.time, "time", return_value=lockout.time.time() + 15 * 60 + 5):
            self.assertIsNone(lockout.locked_response(mock.Mock(META={"HTTP_X_CLIENT_IP": "1.2.3.4"}), "root"))

    def test_username_locked_from_other_ip(self):
        for _ in range(3):
            self.login("zle", ip="1.1.1.1")
        self.assertEqual(self.login("DobreHaslo-123", ip="9.9.9.9").status_code, 429)

    def test_ip_locked_for_other_usernames(self):
        for name in ("a", "b", "c"):
            self.login("zle", username=name)
        self.assertEqual(self.login("DobreHaslo-123", username="d").status_code, 429)

    def test_success_resets_counter(self):
        self.login("zle")
        self.login("zle")
        self.assertEqual(self.login("DobreHaslo-123").status_code, 200)
        self.assertEqual(self.login("zle").status_code, 401)
        self.assertEqual(self.login("zle").status_code, 401)
