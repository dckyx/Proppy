"""Trasy URL API CRM dla modułu nieruchomości (prefiks montowany wyżej w projekcie)."""

from django.urls import include, path

from apps.tenant.operations.exports.views import (
    PropertyExportDetailView,
    PropertyExportSyncView,
    PropertyExportsView,
)
from apps.tenant.operations.valuation.views import (
    PropertyValuationView,
    ValuationDetailView,
    ValuationPdfView,
)
from apps.tenant.properties.document_views import (
    DocumentDetailView,
    DocumentListCreateView,
)
from apps.tenant.properties.gallery_views import (
    GalleryDetailView,
    GalleryListCreateView,
    GalleryReorderView,
)
from apps.tenant.properties.property_views import (
    DictionaryListView,
    PropertyDetailView,
    PropertyListCreateView,
    PropertyRestoreView,
    PropertyStatusView,
)

urlpatterns = [
    path("properties/", PropertyListCreateView.as_view(), name="crm-properties"),
    path(
        "properties/<int:pk>/",
        PropertyDetailView.as_view(),
        name="crm-property-detail",
    ),
    path(
        "properties/<int:pk>/restore/",
        PropertyRestoreView.as_view(),
        name="crm-property-restore",
    ),
    path(
        "properties/<int:pk>/status/",
        PropertyStatusView.as_view(),
        name="crm-property-status",
    ),
    path(
        "properties/<int:pk>/gallery/",
        GalleryListCreateView.as_view(),
        name="crm-property-gallery",
    ),
    path(
        "properties/<int:pk>/gallery/reorder/",
        GalleryReorderView.as_view(),
        name="crm-property-gallery-reorder",
    ),
    path(
        "properties/<int:pk>/gallery/<int:gid>/",
        GalleryDetailView.as_view(),
        name="crm-property-gallery-item",
    ),
    path(
        "properties/<int:pk>/documents/",
        DocumentListCreateView.as_view(),
        name="crm-property-documents",
    ),
    path(
        "properties/<int:pk>/documents/<int:did>/",
        DocumentDetailView.as_view(),
        name="crm-property-document-item",
    ),
    # Wycena + portale
    path(
        "properties/<int:pk>/valuation/",
        PropertyValuationView.as_view(),
        name="crm-property-valuation",
    ),
    path(
        "valuations/<int:pk>/",
        ValuationDetailView.as_view(),
        name="crm-valuation-detail",
    ),
    path(
        "valuations/<int:pk>/pdf/",
        ValuationPdfView.as_view(),
        name="crm-valuation-pdf",
    ),
    path(
        "properties/<int:pk>/exports/",
        PropertyExportsView.as_view(),
        name="crm-property-exports",
    ),
    path(
        "properties/<int:pk>/exports/<int:export_id>/",
        PropertyExportDetailView.as_view(),
        name="crm-property-export-detail",
    ),
    path(
        "properties/<int:pk>/exports/<int:export_id>/sync/",
        PropertyExportSyncView.as_view(),
        name="crm-property-export-sync",
    ),
    path(
        "dictionaries/<str:kind>/",
        DictionaryListView.as_view(),
        name="crm-dictionaries",
    ),
    # Klienci, matching, pipeline, umowy
    path("", include("apps.tenant.crm.crm_urls")),
]
