"""Jednorazowo zwalnia e-mail i login kont usuniętych starym kodem (miękkie usunięcie).

Konta superużytkowników (zarządzane przez platform_sync, dopasowanie po username)
są pomijane.

Użycie (dla wszystkich biur):
    python manage.py release_deleted_identities --dry-run
    python manage.py release_deleted_identities
"""

from django.core.management.base import BaseCommand
from django_tenants.utils import get_tenant_model, schema_context

from apps.tenant.users.user_identity import _release_identity
from apps.tenant.users.models import User


class Command(BaseCommand):
    help = "Zwalnia e-mail/login usuniętych kont we wszystkich schematach tenantów."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="Tylko wypisz zmiany.")

    def handle(self, *args, **opts):
        dry = opts["dry_run"]
        total = 0
        for tenant in get_tenant_model().objects.exclude(schema_name="public"):
            with schema_context(tenant.schema_name):
                for user in User.objects.filter(deleted_at__isnull=False, is_superuser=False):
                    before = (user.email, user.username)
                    _release_identity(user)
                    if before == (user.email, user.username):
                        continue
                    total += 1
                    self.stdout.write(
                        f"[{tenant.schema_name}] #{user.pk}: {before[0]} / {before[1]} "
                        f"-> {user.email} / {user.username}"
                    )
                    if not dry:
                        user.save(update_fields=["email", "username"])
        self.stdout.write(self.style.SUCCESS(
            f"{'Do zmiany' if dry else 'Zmieniono'}: {total}"
        ))
