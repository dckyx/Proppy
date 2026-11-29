from django.urls import path

from apps.tenant.properties.public_views import (
    AgencyPublicView,
    LeadCreatePublicView,
    PropertyDetailPublicView,
    PropertyListPublicView,
    PropertyViewPublicView,
    TeamPublicView,
)

urlpatterns = [
    path("agency/", AgencyPublicView.as_view(), name="public-agency"),
    path("properties/", PropertyListPublicView.as_view(), name="public-properties"),
    path(
        "properties/<str:lookup>/view/",
        PropertyViewPublicView.as_view(),
        name="public-property-view",
    ),
    path(
        "properties/<str:lookup>/",
        PropertyDetailPublicView.as_view(),
        name="public-property-detail",
    ),
    path("team/", TeamPublicView.as_view(), name="public-team"),
    path("leads/", LeadCreatePublicView.as_view(), name="public-leads"),
]
