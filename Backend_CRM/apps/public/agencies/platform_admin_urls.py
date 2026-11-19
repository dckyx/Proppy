"""Trasy panelu administratora platformy - tylko w schemacie publicznym (urls_public)."""

from django.urls import path

from . import platform_admin_views as v

urlpatterns = [
    path("login/start/", v.LoginStartView.as_view()),
    path("login/enroll/", v.LoginEnrollView.as_view()),
    path("login/verify/", v.LoginVerifyView.as_view()),
    path("passkey/register/options/", v.RegisterOptionsView.as_view()),
    path("passkey/register/verify/", v.RegisterVerifyView.as_view()),
    path("password/", v.PasswordView.as_view()),
    path("logout/", v.LogoutView.as_view()),
    path("passkeys/", v.PasskeyListView.as_view()),
    path("passkeys/<int:pk>/", v.PasskeyDetailView.as_view()),
    path("overview/", v.OverviewView.as_view()),
    path("agencies/", v.AgencyListView.as_view()),
    path("agencies/<int:pk>/", v.AgencyDetailView.as_view()),
    path("agencies/<int:pk>/enter/", v.AgencyEnterView.as_view()),
    path("agencies/<int:pk>/restore/", v.AgencyRestoreView.as_view()),
    path("agencies/<int:pk>/domains/", v.DomainListView.as_view()),
    path("agencies/<int:pk>/domains/<int:domain_id>/", v.DomainDetailView.as_view()),
    path("agencies/<int:pk>/admins/", v.AgencyAdminsView.as_view()),
    path("agencies/<int:pk>/admins/<int:user_id>/reset-password/", v.ResetAdminPasswordView.as_view()),
    path("demos/", v.DemoCreateView.as_view()),
    path("agencies/<int:pk>/demo/<str:action>/", v.DemoActionView.as_view()),
    path("audit/", v.AuditLogView.as_view()),
    path("inquiries/", v.InquiryListView.as_view()),
    path("inquiries/<int:pk>/", v.InquiryDetailView.as_view()),
    path("settings/", v.SettingsView.as_view()),
]
