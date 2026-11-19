from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from .tokens import PasswordAwareRefreshSerializer

from .auth_views import (
    ChangePasswordView,
    ForgotPasswordView,
    LoginView,
    LogoutView,
    MeView,
    PlatformEnterView,
    RequestPasswordChangeView,
)

urlpatterns = [
    path("login/", LoginView.as_view(), name="auth-login"),
    path("logout/", LogoutView.as_view(), name="auth-logout"),
    path("me/", MeView.as_view(), name="auth-me"),
    path("platform-enter/", PlatformEnterView.as_view(), name="auth-platform-enter"),
    path(
        "change-password/",
        ChangePasswordView.as_view(),
        name="auth-change-password",
    ),
    path(
        "request-password-change/",
        RequestPasswordChangeView.as_view(),
        name="auth-request-password-change",
    ),
    path(
        "forgot-password/",
        ForgotPasswordView.as_view(),
        name="auth-forgot-password",
    ),
    path("refresh/", TokenRefreshView.as_view(serializer_class=PasswordAwareRefreshSerializer), name="auth-refresh"),
]
