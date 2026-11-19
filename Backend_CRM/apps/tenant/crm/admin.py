from django.contrib import admin

from .models import (
    AgencyContract,
    Appointment,
    Client,
    ClientPropertyMatch,
    ClientRequirement,
    Lead,
    PropertyViewing,
    Task,
)


class ClientRequirementInline(admin.StackedInline):
    model = ClientRequirement
    extra = 0


@admin.register(Client)
class ClientAdmin(admin.ModelAdmin):
    list_display = ("first_name", "last_name", "email", "is_buyer", "is_seller", "status", "agent")
    list_filter = ("is_buyer", "is_seller", "status")
    search_fields = ("first_name", "last_name", "email", "phone")
    inlines = [ClientRequirementInline]


@admin.register(Lead)
class LeadAdmin(admin.ModelAdmin):
    list_display = ("name", "email", "phone", "property", "status")
    list_filter = ("status",)
    search_fields = ("name", "email", "phone")


@admin.register(ClientPropertyMatch)
class ClientPropertyMatchAdmin(admin.ModelAdmin):
    list_display = ("client", "property", "match_score", "is_notified")
    list_filter = ("is_notified",)


@admin.register(Appointment)
class AppointmentAdmin(admin.ModelAdmin):
    list_display = ("agent", "client", "property", "start_time", "meeting_type", "status")
    list_filter = ("status", "meeting_type")


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = ("title", "agent", "client", "due_date", "is_completed")
    list_filter = ("is_completed",)


@admin.register(PropertyViewing)
class PropertyViewingAdmin(admin.ModelAdmin):
    list_display = ("property", "client", "agent", "viewing_date", "status")
    list_filter = ("status",)


@admin.register(AgencyContract)
class AgencyContractAdmin(admin.ModelAdmin):
    list_display = ("client", "agent", "property", "contract_type", "status", "start_date")
    list_filter = ("status", "contract_type")
