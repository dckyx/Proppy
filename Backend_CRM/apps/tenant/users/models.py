from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    ROLE_CHOICES = (
        ('admin', 'Administrator - biuro'),
        ('user', 'Agent - biuro'),
    )

    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default='user')
    phone = models.CharField(max_length=40, blank=True, default="")
    # Stabilna referencja S3 (s3://…) lub legacy http(s) /media — nie surowy URLField
    photo_url = models.CharField(max_length=1024, blank=True, null=True)
    # Stanowisko pokazywane na stronie „Nasz zespół” (ustawia administrator biura)
    position = models.CharField(max_length=120, blank=True, default="")
    deleted_at = models.DateTimeField(blank=True, null=True)
    # Właściciel biura (konto założone przy rejestracji biura). Tylko on nadaje i odbiera
    # uprawnienia administratora; jego konta nie da się zdegradować ani usunąć.
    is_owner = models.BooleanField(default=False)
    # Sekret w adresie subskrypcji kalendarza (Apple / Google / Outlook); pusty = brak linku.
    calendar_token = models.CharField(max_length=64, blank=True, default="", db_index=True)
    # Preferencje pulpitu CRM: lista id widżetów w kolejności wyświetlania
    dashboard_layout = models.JSONField(default=list, blank=True)
    # Prywatny adres: dostaje dane logowania i hasła tymczasowe (login to adres biura)
    personal_email = models.EmailField(blank=True, default="")
    # Hasło tymczasowe: do czasu ustawienia własnego CRM jest zablokowany
    must_change_password = models.BooleanField(default=False)
    # Powiadomienia e-mail (w aplikacji dostaje każdy zawsze): spotkania i nowe leady
    email_notify_appointments = models.BooleanField(default=True)
    email_notify_leads = models.BooleanField(default=True)

    @property
    def can_manage_all_tenants(self) -> bool:
        """Superużytkownik Django w schemacie publicznym — dostęp do wszystkich tenantów biur."""
        return bool(self.is_superuser)

    def __str__(self):
        return f"{self.username} {self.last_name} ({self.username})"
