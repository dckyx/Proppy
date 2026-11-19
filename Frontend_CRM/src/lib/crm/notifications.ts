/**
 * API powiadomień CRM (/api/crm/notifications/...).
 */

import type { Notification, NotificationType } from "@/types/ops";
import { crmFetch } from "@/lib/crm/http";

export type CrmNotification = Notification & {
  message?: string;
};

type PaginatedNotifications = {
  count: number;
  results: CrmNotification[];
};

export function listNotifications(
  params: {
    is_read?: boolean;
    type?: NotificationType | string;
  } = {},
) {
  return crmFetch<PaginatedNotifications>("notifications", {
    searchParams: {
      is_read:
        params.is_read === undefined
          ? undefined
          : params.is_read
            ? "true"
            : "false",
      type: params.type,
    },
  });
}

export function getUnreadNotificationCount() {
  return crmFetch<{ count: number }>("notifications/unread-count");
}

export function markNotificationRead(id: number) {
  return crmFetch<CrmNotification>(`notifications/${id}/read`, {
    method: "POST",
  });
}

export function markAllNotificationsRead() {
  return crmFetch<{ updated: number }>("notifications/read-all", {
    method: "POST",
  });
}
