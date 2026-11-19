from django.core.management.base import BaseCommand

from apps.tenant.users.platform_sync import sync_all_platform_superusers


class Command(BaseCommand):
    help = (
        "Skopiuj superużytkowników Django ze schematu publicznego do każdego tenanta "
        "(logowanie do admina dowolnego biura)."
    )

    def handle(self, *args, **options):
        supers, writes = sync_all_platform_superusers()
        self.stdout.write(
            self.style.SUCCESS(
                f"Synced {supers} public superuser(s) across tenants "
                f"({writes} schema write(s))."
            )
        )
