from django import forms
from django.contrib import admin
from django.core.exceptions import ValidationError
from django.urls import reverse
from django.utils.html import format_html

from .models import Agency, Domain


def validate_tenant_domain(value: str) -> None:
    value = (value or "").strip().lower()
    if not value:
        raise ValidationError("Domain is required.")
    if "://" in value or "/" in value:
        raise ValidationError(
            "Enter only the hostname, e.g. biuro.localhost — no http:// or path."
        )
    if value in {"localhost", "127.0.0.1"}:
        return
    # lokalnie host wygląda tak: {slug}.localhost (albo domena z kropką)
    if value.endswith(".localhost") or "." in value:
        return
    raise ValidationError(
        "For local frontend use '{slug}.localhost' (e.g. biuro.localhost), "
        "not just the schema name."
    )


class DomainInlineForm(forms.ModelForm):
    class Meta:
        model = Domain
        fields = "__all__"

    def clean_domain(self):
        domain = (self.cleaned_data.get("domain") or "").strip().lower()
        validate_tenant_domain(domain)
        return domain


class DomainInline(admin.TabularInline):
    model = Domain
    form = DomainInlineForm
    max_num = 3
    extra = 1
    verbose_name_plural = "Domains (hostname the frontend/API will use)"


@admin.register(Agency)
class AgencyAdmin(admin.ModelAdmin):
    list_display = ("name", "schema_name", "nip", "manage_tenant_link")
    search_fields = ("name", "schema_name", "nip")
    inlines = [DomainInline]
    readonly_fields = ("manage_tenant_link",)

    @admin.display(description="Platform access")
    def manage_tenant_link(self, obj):
        if not obj or not obj.schema_name or obj.deleted_at:
            return "—"
        url = reverse("platform_enter_tenant", kwargs={"schema_name": obj.schema_name})
        return format_html(
            '<a class="button" href="{}">Manage tenant data</a>',
            url,
        )


class DomainAdminForm(forms.ModelForm):
    class Meta:
        model = Domain
        fields = "__all__"

    def clean_domain(self):
        domain = (self.cleaned_data.get("domain") or "").strip().lower()
        validate_tenant_domain(domain)
        return domain


@admin.register(Domain)
class DomainAdmin(admin.ModelAdmin):
    form = DomainAdminForm
    list_display = ("domain", "is_primary", "tenant")
    search_fields = ("domain",)
    list_filter = ("is_primary",)
