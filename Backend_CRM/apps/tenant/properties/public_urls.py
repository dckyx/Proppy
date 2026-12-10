from django.urls import path

from apps.tenant.properties.seo_views import RobotsPublicView, SitemapPublicView
from apps.tenant.properties.public_views import (
    AgencyPublicView,
    LeadCreatePublicView,
    PropertyDetailPublicView,
    PropertyListPublicView,
    PropertyViewPublicView,
    TeamPublicView,
)

urlpatterns = [
    path("robots.txt", RobotsPublicView.as_view(), name="public-robots"),
    path("sitemap.xml", SitemapPublicView.as_view(), name="public-sitemap"),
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
