"""Trasy URL API CRM: klienci, dopasowania, lejek sprzedaży i umowy."""

from django.urls import path

from apps.tenant.crm.calendar_views import (
    AppointmentDetailView,
    AppointmentIcsView,
    AppointmentListCreateView,
    AppointmentNotifyClientView,
    CalendarExportView,
    CalendarFeedInfoView,
    ViewingDetailView,
    ViewingListCreateView,
)
from apps.tenant.crm.client_views import (
    AgentOptionsView,
    ClientDetailView,
    ClientListCreateView,
    ClientRequirementView,
    ClientRunMatchingView,
    DeletionRequestDecisionView,
    DeletionRequestListView,
    MatchDetailView,
    MatchListView,
    MatchPdfView,
    MatchSendView,
)
from apps.tenant.crm.contract_views import (
    ContractDetailView,
    ContractFileView,
    ContractListCreateView,
    ContractStatusView,
)
from apps.tenant.crm.lead_views import (
    LeadConvertView,
    LeadDetailView,
    LeadListCreateView,
    LeadScheduleView,
)
from apps.tenant.crm.task_views import TaskDetailView, TaskListCreateView
from apps.tenant.crm.market_views import MarketPricesView, MarketTransactionsView
from apps.tenant.crm.dashboard_office import DashboardOfficeStatsView
from apps.tenant.crm.dashboard_ranking import (
    DashboardHotOffersView,
    DashboardRankingView,
)
from apps.tenant.crm.dashboard_schedule import (
    AgentWorkSlotListView,
    DashboardScheduleView,
)
from apps.tenant.operations.agency.views import (
    AgencyBrandingView,
    AgencySettingsView,
    RewatermarkView,
)
from apps.tenant.operations.notifications.views import (
    AuditLogDetailView,
    AuditLogListView,
    NotificationListView,
    NotificationReadAllView,
    NotificationReadView,
    NotificationUnreadCountView,
)
from apps.tenant.users.dashboard_layout_views import DashboardLayoutView
from apps.tenant.users.team_views import (
    TeamInviteView,
    TeamUserDetailView,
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
    path("matches/send/", MatchSendView.as_view(), name="crm-matches-send"),
    path("matches/pdf/", MatchPdfView.as_view(), name="crm-matches-pdf"),
    path("matches/<int:pk>/", MatchDetailView.as_view(), name="crm-match-detail"),
    # lejek sprzedaży
    path("leads/", LeadListCreateView.as_view(), name="crm-leads"),
    path("leads/<int:pk>/", LeadDetailView.as_view(), name="crm-lead-detail"),
    path(
        "leads/<int:pk>/convert/",
        LeadConvertView.as_view(),
        name="crm-lead-convert",
    ),
    path(
        "leads/<int:pk>/schedule/",
        LeadScheduleView.as_view(),
        name="crm-lead-schedule",
    ),
    path("tasks/", TaskListCreateView.as_view(), name="crm-tasks"),
    path("tasks/<int:pk>/", TaskDetailView.as_view(), name="crm-task-detail"),
    path(
        "appointments/",
        AppointmentListCreateView.as_view(),
        name="crm-appointments",
    ),
    path(
        "appointments/<int:pk>/notify-client/",
        AppointmentNotifyClientView.as_view(),
        name="crm-appointment-notify-client",
    ),
    path(
        "appointments/<int:pk>/ics/",
        AppointmentIcsView.as_view(),
        name="crm-appointment-ics",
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
    # powiadomienia, audyt, ustawienia i zespół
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
    path("calendar/feed/", CalendarFeedInfoView.as_view(), name="crm-calendar-feed"),
    path("calendar/export/", CalendarExportView.as_view(), name="crm-calendar-export"),
    path("deletion-requests/", DeletionRequestListView.as_view(), name="crm-deletion-requests"),
    path(
        "deletion-requests/<int:pk>/<str:decision>/",
        DeletionRequestDecisionView.as_view(),
        name="crm-deletion-decision",
    ),
    path(
        "users/<int:pk>/photo/",
        TeamUserPhotoView.as_view(),
        name="crm-user-photo",
    ),
    path("market/prices/", MarketPricesView.as_view(), name="crm-market-prices"),
    path(
        "market/transactions/",
        MarketTransactionsView.as_view(),
        name="crm-market-transactions",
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
