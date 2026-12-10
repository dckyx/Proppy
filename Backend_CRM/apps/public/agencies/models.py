import secrets

from django.contrib.auth.hashers import check_password, make_password
from django.db import models
from django_tenants.models import DomainMixin, TenantMixin


class Agency(TenantMixin):
    name = models.CharField(max_length=255)
    nip = models.CharField(max_length=20, blank=True, null=True)
    address = models.CharField(max_length=255, blank=True, default="")  # adres w stopce strony
    # linki do social mediów w stopce (facebook, instagram, linkedin, youtube, tiktok, x)
    social_links = models.JSONField(default=dict, blank=True)
    email = models.EmailField(blank=True, null=True)
    phone = models.CharField(max_length=20, blank=True, null=True)
    theme_settings = models.JSONField(default=dict, blank=True)
    seo_metadata = models.JSONField(default=dict, blank=True)
    site_layout = models.JSONField(default=dict, blank=True)  # homepage modules etc.
    # ustawienia wyświetlania ofert na stronie biura i znak wodny
    listing_settings = models.JSONField(default=dict, blank=True)
    deleted_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, null=True, blank=True)  # starsze biura: brak daty
    suspended_at = models.DateTimeField(null=True, blank=True)  # zawieszone przez administratora platformy
    is_demo = models.BooleanField(default=False)  # biuro demonstracyjne z danymi testowymi

    auto_create_schema = True       # automatycznie utworzy schemat w postgresie o nazwie "schema_name"

    def __str__(self):
        return self.name

def new_verification_token() -> str:
    return secrets.token_hex(16)


class Domain(DomainMixin):
    """Domena biura. Domena klienta zaczyna publikację dopiero po potwierdzeniu własności (rekord DNS TXT)."""

    verification_token = models.CharField(max_length=64, default=new_verification_token, editable=False)
    verified_at = models.DateTimeField(null=True, blank=True)


class PlatformAdmin(models.Model):
    """Model konta administratora platformy: login i hasło (zapisane jako hash)."""

    username = models.CharField(max_length=60, unique=True)
    password_hash = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True)

    def set_password(self, raw: str) -> None:
        self.password_hash = make_password(raw)

    def check_password(self, raw: str) -> bool:
        return check_password(raw, self.password_hash)

    def __str__(self):
        return self.username


class PlatformPasskey(models.Model):
    """Model odcisku palca albo biometrii urządzenia (WebAuthn), czyli drugiego składnika logowania."""

    name = models.CharField(max_length=100)
    credential_id = models.BinaryField(unique=True)
    public_key = models.BinaryField()
    sign_count = models.PositiveBigIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    last_used_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return self.name


class PlatformSettings(models.Model):
    """Ustawienia ogólne platformy (zawsze jeden wiersz w tabeli)."""

    signups_enabled = models.BooleanField(default=True)  # samodzielna rejestracja biur na stronie
    max_agencies = models.PositiveIntegerField(default=0)  # 0 = bez limitu
    support_email = models.EmailField(blank=True)
    dns_target = models.CharField(max_length=255, blank=True)  # dokąd klient kieruje rekord DNS własnej domeny
    # wspólny szablon robots.txt dla wszystkich biur (puste = wbudowany); symbole: {host}, {sitemap}
    robots_txt_template = models.TextField(blank=True, default="")

    @classmethod
    def get(cls) -> "PlatformSettings":
        return cls.objects.first() or cls.objects.create()


class PlatformAuditLog(models.Model):
    """Dziennik panelu platformy. Zapisujemy w nim logowania i zmiany (kto, co i kiedy)."""

    action = models.CharField(max_length=40)
    target = models.CharField(max_length=255, blank=True)
    detail = models.CharField(max_length=500, blank=True)
    ip = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at", "-id"]


class ContactRequest(models.Model):
    """Zapytanie o założenie biura, wysłane z formularza kontaktowego."""

    name = models.CharField(max_length=120)
    agency_name = models.CharField(max_length=160, blank=True)
    email = models.EmailField()
    phone = models.CharField(max_length=32, blank=True)
    message = models.TextField(max_length=4000, blank=True)
    handled = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]


class MarketPrice(models.Model):
    """Średnia cena za m² w danym mieście w danym kwartale."""

    SEGMENTS = [("primary", "Rynek pierwotny"), ("secondary", "Rynek wtórny")]
    PRICE_TYPES = [("offer", "Ceny ofertowe"), ("transaction", "Ceny transakcyjne")]

    city = models.CharField(max_length=100)
    segment = models.CharField(max_length=12, choices=SEGMENTS)
    price_type = models.CharField(max_length=12, choices=PRICE_TYPES)
    year = models.PositiveSmallIntegerField()
    quarter = models.PositiveSmallIntegerField()  # 1-4
    avg_price_m2 = models.DecimalField(max_digits=10, decimal_places=2)
    source = models.CharField(max_length=100, default="NBP")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["city", "year", "quarter"]
        constraints = [
            models.UniqueConstraint(
                fields=["city", "segment", "price_type", "year", "quarter"],
                name="uniq_market_price_point",
            )
        ]

    def __str__(self):
        return f"{self.city} {self.year}/Q{self.quarter} {self.segment} {self.price_type}: {self.avg_price_m2}"
