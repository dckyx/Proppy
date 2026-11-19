from django.contrib import admin

from .models import (
    AdditionalFeature,
    HeatingType,
    MediaType,
    PropertyMedia,
    SecurityType,
)


@admin.register(HeatingType)
class HeatingTypeAdmin(admin.ModelAdmin):
    search_fields = ("name",)


@admin.register(MediaType)
class MediaTypeAdmin(admin.ModelAdmin):
    search_fields = ("name",)


@admin.register(SecurityType)
class SecurityTypeAdmin(admin.ModelAdmin):
    search_fields = ("name",)


@admin.register(AdditionalFeature)
class AdditionalFeatureAdmin(admin.ModelAdmin):
    search_fields = ("name",)


@admin.register(PropertyMedia)
class PropertyMediaAdmin(admin.ModelAdmin):
    list_display = ("property", "media_type", "location_status")
    list_filter = ("location_status", "media_type")
    search_fields = ("property__title", "media_type__name")
    raw_id_fields = ("property",)
    autocomplete_fields = ("media_type",)
