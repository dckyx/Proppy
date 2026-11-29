"""Trasy panelu administratora platformy - tylko w schemacie publicznym (urls_public)."""

from django.urls import path

from . import platform_admin_agencies as agencies
from . import platform_admin_auth as auth
from . import platform_admin_content as content

urlpatterns = [
    path("login/start/", auth.LoginStartView.as_view()),
    path("login/enroll/", auth.LoginEnrollView.as_view()),
    path("login/verify/", auth.LoginVerifyView.as_view()),
    path("passkey/register/options/", auth.RegisterOptionsView.as_view()),
    path("passkey/register/verify/", auth.RegisterVerifyView.as_view()),
    path("password/", auth.PasswordView.as_view()),
    path("logout/", auth.LogoutView.as_view()),
    path("passkeys/", auth.PasskeyListView.as_view()),
    path("passkeys/<int:pk>/", auth.PasskeyDetailView.as_view()),
    path("overview/", agencies.OverviewView.as_view()),
    path("agencies/", agencies.AgencyListView.as_view()),
    path("agencies/<int:pk>/", agencies.AgencyDetailView.as_view()),
    path("agencies/<int:pk>/enter/", agencies.AgencyEnterView.as_view()),
    path("agencies/<int:pk>/restore/", agencies.AgencyRestoreView.as_view()),
    path("agencies/<int:pk>/domains/", agencies.DomainListView.as_view()),
    path("agencies/<int:pk>/domains/<int:domain_id>/", agencies.DomainDetailView.as_view()),
    path("agencies/<int:pk>/admins/", agencies.AgencyAdminsView.as_view()),
    path("agencies/<int:pk>/users/", agencies.AgencyUsersView.as_view()),
    path("agencies/<int:pk>/users/<int:user_id>/", agencies.AgencyUserDetailView.as_view()),
    path("agencies/<int:pk>/admins/<int:user_id>/reset-password/", agencies.ResetAdminPasswordView.as_view()),
    path("demos/", content.DemoCreateView.as_view()),
    path("agencies/<int:pk>/demo/<str:action>/", content.DemoActionView.as_view()),
    path("audit/", agencies.AuditLogView.as_view()),
    path("inquiries/", content.InquiryListView.as_view()),
    path("inquiries/<int:pk>/", content.InquiryDetailView.as_view()),
    path("settings/", agencies.SettingsView.as_view()),
    path("market-prices/", content.MarketPriceView.as_view()),
]
