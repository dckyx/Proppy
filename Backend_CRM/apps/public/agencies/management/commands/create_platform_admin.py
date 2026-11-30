"""Zakłada (lub zmienia) konto administratora platformy - jedyne, bez kreatora w przeglądarce.

    python manage.py create_platform_admin --username hubert          # hasło poda się w terminalu
    python manage.py create_platform_admin --username hubert --reset-fingerprints   # np. po utracie telefonu

Pierwszy odcisk palca urządzenie zapisze przy pierwszym logowaniu w panelu.
"""

import getpass

from django.core.management.base import BaseCommand, CommandError

from apps.public.agencies.models import PlatformAdmin, PlatformPasskey
from apps.public.agencies.platform_admin.credentials import password_error


class Command(BaseCommand):
    help = "Zakłada lub aktualizuje konto administratora platformy."

    def add_arguments(self, parser):
        parser.add_argument("--username", required=True)
        parser.add_argument(
            "--reset-fingerprints",
            action="store_true",
            help="Usuń zapisane odciski palca (następne logowanie zapisze nowy).",
        )

    def handle(self, *args, **options):
        username = options["username"].strip()
        if len(username) < 3:
            raise CommandError("Login musi mieć co najmniej 3 znaki.")
        password = getpass.getpass("Hasło: ")
        if password != getpass.getpass("Powtórz hasło: "):
            raise CommandError("Hasła nie są takie same.")
        err = password_error(password)
        if err:
            raise CommandError(err)

        # jest tylko jedno konto, więc istniejące zostaje nadpisane (nowy login i hasło)
        admin = PlatformAdmin.objects.first() or PlatformAdmin()
        admin.username = username
        admin.set_password(password)
        admin.save()
        PlatformAdmin.objects.exclude(pk=admin.pk).delete()
        if options["reset_fingerprints"]:
            deleted, _ = PlatformPasskey.objects.all().delete()
            self.stdout.write(self.style.WARNING(f"Usunięto odcisków palca: {deleted}"))
        self.stdout.write(self.style.SUCCESS(f"Konto administratora platformy: {username}"))
