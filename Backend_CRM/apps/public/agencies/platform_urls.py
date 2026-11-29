"""Trasy API platformy SaaS (signup / lista biur)."""

from django.urls import path

from apps.public.agencies.public_views import (
    ContactRequestView,
    PlatformSlugAvailableView,
)

urlpatterns = [
    path("contact/", ContactRequestView.as_view(), name="platform-contact"),
    path(
        "slug-available/",
        PlatformSlugAvailableView.as_view(),
        name="platform-slug-available",
    ),
]
