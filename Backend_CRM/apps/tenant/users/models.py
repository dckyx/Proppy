from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    ROLE_CHOICES = (
        ('admin', 'Administrator - biuro'),
        ('user', 'Agent - biuro'),
    )

    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default='user')
    phone = models.CharField(max_length=40, blank=True, default="")
    # stałe odwołanie S3 (s3://…) albo stare http(s) /media
    photo_url = models.CharField(max_length=1024, blank=True, null=True)
    # stanowisko pokazywane na stronie "Nasz zespół"
    position = models.CharField(max_length=120, blank=True, default="")
    deleted_at = models.DateTimeField(blank=True, null=True)
    # właściciel biura (konto założone przy rejestracji biura)
    is_owner = models.BooleanField(default=False)
    # sekret w adresie subskrypcji kalendarza (Apple, Google, Outlook)
    calendar_token = models.CharField(max_length=64, blank=True, default="", db_index=True)
    # ustawienia pulpitu CRM: lista id widżetów w kolejności wyświetlania
    dashboard_layout = models.JSONField(default=list, blank=True)
    # prywatny adres, na który idą dane logowania i hasła tymczasowe
    personal_email = models.EmailField(blank=True, default="")
    # hasło tymczasowe: do ustawienia własnego hasła CRM jest zablokowany
    must_change_password = models.BooleanField(default=False)
    # powiadomienia e-mail (w aplikacji dostaje je każdy zawsze): spotkania i nowe leady
    email_notify_appointments = models.BooleanField(default=True)
    email_notify_leads = models.BooleanField(default=True)

    @property
    def can_manage_all_tenants(self) -> bool:
        """Superużytkownik Django w schemacie publicznym, ma dostęp do wszystkich biur."""
        return bool(self.is_superuser)

    def __str__(self):
        return f"{self.username} {self.last_name} ({self.username})"
