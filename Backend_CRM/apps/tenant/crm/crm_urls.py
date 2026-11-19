"""Trasy URL API CRM: klienci, matching, pipeline, umowy."""

from django.urls import path

from apps.tenant.crm.crm_views import (
    AgentOptionsView,
    AppointmentDetailView,
    AppointmentListCreateView,
    ClientDetailView,
    ClientListCreateView,
    ClientRequirementView,
    ClientRunMatchingView,
    ContractDetailView,
    ContractFileView,
    ContractListCreateView,
    ContractStatusView,
    LeadConvertView,
    LeadDetailView,
    LeadListCreateView,
    MatchDetailView,
    MatchListView,
    TaskDetailView,
    TaskListCreateView,
    ViewingDetailView,
    ViewingListCreateView,
)
from apps.tenant.crm.dashboard_insights import (
    AgentWorkSlotListView,
    DashboardHotOffersView,
    DashboardOfficeStatsView,
    DashboardRankingView,
    DashboardScheduleView,
)
from apps.tenant.operations.ops_views import (
    AgencyBrandingView,
    AgencySettingsView,
    RewatermarkView,
    AuditLogDetailView,
    AuditLogListView,
    NotificationListView,
    NotificationReadAllView,
    NotificationReadView,
    NotificationUnreadCountView,
)
from apps.tenant.users.crm_views import (
    DashboardLayoutView,
    TeamInviteView,
    TeamUserDetailView,
    TeamUserOffboardView,
    TeamUserListView,
    TeamUserPhotoView,
)

urlpatterns = [
    path("agents/", AgentOptionsView.as_view(), name="crm-agents"),
    path("clients/", ClientListCreateView.as_view(), name="crm-clients"),
    path("clients/<int:pk>/", ClientDetailView.as_view(), name="crm-client-detail"),
    path(
        "clients/<int:pk>/requirements/",
        ClientRequirementView.as_view(),
        name="crm-client-requirements",
    ),
    path(
        "clients/<int:pk>/run-matching/",
        ClientRunMatchingView.as_view(),
        name="crm-client-run-matching",
    ),
    path("matches/", MatchListView.as_view(), name="crm-matches"),
    path("matches/<int:pk>/", MatchDetailView.as_view(), name="crm-match-detail"),
    # Pipeline
    path("leads/", LeadListCreateView.as_view(), name="crm-leads"),
    path("leads/<int:pk>/", LeadDetailView.as_view(), name="crm-lead-detail"),
    path(
        "leads/<int:pk>/convert/",
        LeadConvertView.as_view(),
        name="crm-lead-convert",
    ),
    path("tasks/", TaskListCreateView.as_view(), name="crm-tasks"),
    path("tasks/<int:pk>/", TaskDetailView.as_view(), name="crm-task-detail"),
    path(
        "appointments/",
        AppointmentListCreateView.as_view(),
        name="crm-appointments",
    ),
    path(
        "appointments/<int:pk>/",
        AppointmentDetailView.as_view(),
        name="crm-appointment-detail",
    ),
    path("viewings/", ViewingListCreateView.as_view(), name="crm-viewings"),
    path(
        "viewings/<int:pk>/",
        ViewingDetailView.as_view(),
        name="crm-viewing-detail",
    ),
    # Umowy
    path("contracts/", ContractListCreateView.as_view(), name="crm-contracts"),
    path(
        "contracts/<int:pk>/",
        ContractDetailView.as_view(),
        name="crm-contract-detail",
    ),
    path(
        "contracts/<int:pk>/status/",
        ContractStatusView.as_view(),
        name="crm-contract-status",
    ),
    path(
        "contracts/<int:pk>/file/",
        ContractFileView.as_view(),
        name="crm-contract-file",
    ),
    # Powiadomienia / audyt / ustawienia / zespół
    path(
        "notifications/",
        NotificationListView.as_view(),
        name="crm-notifications",
    ),
    path(
        "notifications/unread-count/",
        NotificationUnreadCountView.as_view(),
        name="crm-notifications-unread",
    ),
    path(
        "notifications/read-all/",
        NotificationReadAllView.as_view(),
        name="crm-notifications-read-all",
    ),
    path(
        "notifications/<int:pk>/read/",
        NotificationReadView.as_view(),
        name="crm-notification-read",
    ),
    path("audit-logs/", AuditLogListView.as_view(), name="crm-audit-logs"),
    path(
        "audit-logs/<int:pk>/",
        AuditLogDetailView.as_view(),
        name="crm-audit-log-detail",
    ),
    path(
        "agency/settings/",
        AgencySettingsView.as_view(),
        name="crm-agency-settings",
    ),
    path(
        "agency/branding/",
        AgencyBrandingView.as_view(),
        name="crm-agency-branding",
    ),
    path(
        "agency/rewatermark/",
        RewatermarkView.as_view(),
        name="crm-agency-rewatermark",
    ),
    path("users/", TeamUserListView.as_view(), name="crm-users"),
    path("users/invite/", TeamInviteView.as_view(), name="crm-users-invite"),
    path("users/<int:pk>/", TeamUserDetailView.as_view(), name="crm-user-detail"),
    path(
        "users/<int:pk>/offboard/",
        TeamUserOffboardView.as_view(),
        name="crm-user-offboard",
    ),
    path(
        "users/<int:pk>/photo/",
        TeamUserPhotoView.as_view(),
        name="crm-user-photo",
    ),
    path(
        "dashboard/layout/",
        DashboardLayoutView.as_view(),
        name="crm-dashboard-layout",
    ),
    path(
        "dashboard/office-stats/",
        DashboardOfficeStatsView.as_view(),
        name="crm-dashboard-office-stats",
    ),
    path(
        "dashboard/ranking/",
        DashboardRankingView.as_view(),
        name="crm-dashboard-ranking",
    ),
    path(
        "dashboard/hot-offers/",
        DashboardHotOffersView.as_view(),
        name="crm-dashboard-hot-offers",
    ),
    path(
        "dashboard/schedule/",
        DashboardScheduleView.as_view(),
        name="crm-dashboard-schedule",
    ),
    path(
        "users/<int:pk>/work-slots/",
        AgentWorkSlotListView.as_view(),
        name="crm-user-work-slots",
    ),
]
