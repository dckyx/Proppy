from django.db import models


class HeatingType(models.Model):
    name = models.CharField(max_length=100)

    def __str__(self):
        return self.name


class MediaType(models.Model):
    name = models.CharField(max_length=100)

    def __str__(self):
        return self.name


class SecurityType(models.Model):
    name = models.CharField(max_length=100)

    def __str__(self):
        return self.name


class AdditionalFeature(models.Model):
    name = models.CharField(max_length=100)

    def __str__(self):
        return self.name


class PropertyMedia(models.Model):
    """
    ER: property_media — powiązanie ofert ze słownikiem mediów
    oraz location_status (na działce / w ulicy / planowane / …).
    """

    LOCATION_STATUS_CHOICES = (
        ("on_site", "Na działce / w budynku"),
        ("in_street", "W ulicy"),
        ("at_border", "Na granicy działki"),
        ("planned", "Planowane"),
        ("none", "Brak"),
        ("unknown", "Nieznany"),
    )

    property = models.ForeignKey(
        "properties.Property",
        on_delete=models.CASCADE,
        related_name="media_links",
    )
    media_type = models.ForeignKey(
        MediaType,
        on_delete=models.CASCADE,
        related_name="property_links",
        db_column="mediatype_id",
    )
    location_status = models.CharField(
        max_length=50,
        choices=LOCATION_STATUS_CHOICES,
        default="unknown",
        blank=True,
    )

    class Meta:
        # Zachowaj fizyczną tabelę z pierwotnego M2M / starego through
        db_table = "properties_property_media"
        unique_together = (("property", "media_type"),)
        verbose_name = "Property media"
        verbose_name_plural = "Property media"

    def __str__(self):
        return f"{self.property_id} ↔ {self.media_type_id} ({self.location_status})"
