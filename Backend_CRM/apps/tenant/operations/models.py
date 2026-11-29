from django.contrib.gis.db import models as gis_models
from django.db import models


class PropertyExport(models.Model):
    """Status synchronizacji oferty z portalem (Otodom / OLX / Gratka); integracji z API portali nie ma, rekordy zostają w statusie „pending”."""

    property = models.ForeignKey(
        "properties.Property",
        on_delete=models.CASCADE,
        related_name="exports",
    )
    portal_name = models.CharField(max_length=100)
    last_sync = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=50, default="pending")
    external_id = models.CharField(max_length=100, blank=True)
    error_message = models.TextField(blank=True)

    def __str__(self):
        return f"{self.portal_name} · {self.property_id} · {self.status}"


class ValuationRecord(models.Model):
    """Wycena rynkowa m² — wynik zadania Celery (poll job_status)."""

    property = models.ForeignKey(
        "properties.Property",
        on_delete=models.CASCADE,
        related_name="valuations",
    )
    average_market_price_m2 = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True
    )
    lowest_market_price = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True
    )
    highest_market_price = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True
    )
    calculation_date = models.DateTimeField(auto_now_add=True)
    job_status = models.CharField(max_length=20, default="pending")
    pdf_url = models.URLField(max_length=500, blank=True)
    source = models.CharField(max_length=100, blank=True, default="market_estimate")
    currency = models.CharField(max_length=3, default="PLN")
    sample_size = models.PositiveIntegerField(default=0)
    median_price_m2 = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True
    )
    radius_m = models.PositiveIntegerField(null=True, blank=True)
    error_message = models.TextField(blank=True)
    # Podobne transakcje RCN pokazane pod wynikiem (data, adres, metraż, cena…).
    comparables = models.JSONField(default=list, blank=True)
    # Ile nierealnych transakcji odrzucono przed policzeniem statystyk.
    outliers_removed = models.PositiveIntegerField(default=0)

    def __str__(self):
        return f"Valuation #{self.pk} · {self.property_id} · {self.job_status}"


class MarketDataCache(models.Model):
    location_point = gis_models.PointField(srid=4326)
    price_per_m2 = models.DecimalField(max_digits=10, decimal_places=2)
    source = models.CharField(max_length=100)
    fetch_date = models.DateTimeField(auto_now_add=True)


class AuditLog(models.Model):
    user = models.ForeignKey(
        "users.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="audit_logs",
    )
    event_type = models.CharField(max_length=50)
    entity_type = models.CharField(max_length=100)
    entity_id = models.IntegerField()
    old_value = models.JSONField(null=True, blank=True)
    new_value = models.JSONField(null=True, blank=True)
    timestamp = models.DateTimeField(auto_now_add=True)


class Notification(models.Model):
    user = models.ForeignKey(
        "users.User", on_delete=models.CASCADE, related_name="notifications"
    )
    title = models.CharField(max_length=255)
    message = models.TextField()
    type = models.CharField(max_length=50)
    link_url = models.CharField(max_length=500, blank=True, default="")
    is_read = models.BooleanField(default=False)
    read_at = models.DateTimeField(null=True, blank=True)
    scheduled_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
