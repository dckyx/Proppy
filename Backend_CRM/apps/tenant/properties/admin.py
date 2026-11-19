from django.contrib import admin

from apps.tenant.dictionaries.models import PropertyMedia

from .models import (
    PropertyDocument,
    PropertyFlat,
    PropertyGallery,
    PropertyHouse,
    PropertyLocation,
    PropertyPlot,
)


class PropertyLocationInline(admin.StackedInline):
    model = PropertyLocation
    extra = 0


class PropertyMediaInline(admin.TabularInline):
    model = PropertyMedia
    extra = 1
    autocomplete_fields = ("media_type",)
    verbose_name = "Media / utilities"
    verbose_name_plural = "Media / utilities (with location status)"


class PropertyGalleryInline(admin.TabularInline):
    model = PropertyGallery
    extra = 0


class PropertyDocumentInline(admin.TabularInline):
    model = PropertyDocument
    extra = 0


class PropertyAdminMixin:
    filter_horizontal = ("heating", "security", "features")
    inlines = (
        PropertyLocationInline,
        PropertyMediaInline,
        PropertyGalleryInline,
        PropertyDocumentInline,
    )


@admin.register(PropertyFlat)
class PropertyFlatAdmin(PropertyAdminMixin, admin.ModelAdmin):
    list_display = ("title", "transaction_type", "price", "area", "rooms", "status")
    list_filter = ("transaction_type", "status", "market_type")
    search_fields = ("title", "key_number", "description")


@admin.register(PropertyHouse)
class PropertyHouseAdmin(PropertyAdminMixin, admin.ModelAdmin):
    list_display = ("title", "transaction_type", "price", "area", "plot_area", "status")
    list_filter = ("transaction_type", "status", "building_type")
    search_fields = ("title", "key_number")


@admin.register(PropertyPlot)
class PropertyPlotAdmin(PropertyAdminMixin, admin.ModelAdmin):
    list_display = ("title", "transaction_type", "price", "area", "plot_type", "status")
    list_filter = ("transaction_type", "status", "plot_type", "has_mpzp", "has_wz")
    search_fields = ("title", "key_number")
