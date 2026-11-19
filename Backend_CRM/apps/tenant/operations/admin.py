from django.contrib import admin

from .models import (
    AuditLog,
    MarketDataCache,
    Notification,
    PropertyExport,
    ValuationRecord,
)


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ("timestamp", "user", "event_type", "entity_type", "entity_id")
    list_filter = ("event_type", "entity_type")
    readonly_fields = (
        "user",
        "event_type",
        "entity_type",
        "entity_id",
        "old_value",
        "new_value",
        "timestamp",
    )


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ("title", "user", "type", "is_read", "scheduled_at")
    list_filter = ("is_read", "type")


@admin.register(PropertyExport)
class PropertyExportAdmin(admin.ModelAdmin):
    list_display = ("property", "portal_name", "status", "last_sync")
    list_filter = ("status", "portal_name")


@admin.register(ValuationRecord)
class ValuationRecordAdmin(admin.ModelAdmin):
    list_display = (
        "property",
        "average_market_price_m2",
        "lowest_market_price",
        "highest_market_price",
        "calculation_date",
    )


@admin.register(MarketDataCache)
class MarketDataCacheAdmin(admin.ModelAdmin):
    list_display = ("source", "price_per_m2", "fetch_date")
    list_filter = ("source",)
