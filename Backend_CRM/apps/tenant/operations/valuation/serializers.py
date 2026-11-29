"""Serializer wyceny oferty."""

from __future__ import annotations

from rest_framework import serializers

from apps.tenant.operations.models import ValuationRecord



JOB_STATUSES = {"pending", "running", "succeeded", "failed"}


class ValuationSerializer(serializers.ModelSerializer):
    """Mapuje nazwy FE (avg/min/max) na kolumny modelu."""

    avg_price_per_m2 = serializers.DecimalField(
        source="average_market_price_m2",
        max_digits=10,
        decimal_places=2,
        read_only=True,
        allow_null=True,
    )
    min_price_per_m2 = serializers.DecimalField(
        source="lowest_market_price",
        max_digits=10,
        decimal_places=2,
        read_only=True,
        allow_null=True,
    )
    max_price_per_m2 = serializers.DecimalField(
        source="highest_market_price",
        max_digits=10,
        decimal_places=2,
        read_only=True,
        allow_null=True,
    )
    median_price_per_m2 = serializers.DecimalField(
        source="median_price_m2",
        max_digits=10,
        decimal_places=2,
        read_only=True,
        allow_null=True,
    )
    computed_at = serializers.DateTimeField(
        source="calculation_date", read_only=True
    )
    offer_price_per_m2 = serializers.SerializerMethodField()

    class Meta:
        model = ValuationRecord
        fields = (
            "id",
            "property",
            "avg_price_per_m2",
            "min_price_per_m2",
            "max_price_per_m2",
            "median_price_per_m2",
            "sample_size",
            "radius_m",
            "currency",
            "source",
            "computed_at",
            "job_status",
            "pdf_url",
            "error_message",
            "comparables",
            "outliers_removed",
            "offer_price_per_m2",
        )
        read_only_fields = fields

    def get_offer_price_per_m2(self, obj):
        """Cena ofertowa za m² — do porównania ze średnią rynkową w panelu."""
        prop = obj.property
        price = prop.price_pln_calculated or prop.price
        if not price or not prop.area:
            return None
        return round(float(price) / float(prop.area), 2)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        # Raport pobiera się przez zabezpieczony endpoint (wymaga logowania),
        # a nie przez publiczny adres pliku w MEDIA.
        data["pdf_url"] = (
            f"/api/crm/download/valuations/{instance.pk}/pdf" if instance.pdf_url else ""
        )
        return data
