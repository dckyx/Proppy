/**
 * Wywołania API spotkań CRM przez proxy Next (/api/crm/...).
 */

import type { Appointment, AppointmentStatus, MeetingType } from "@/types/crm";
import { crmFetch } from "@/lib/crm/http";

export type CrmAppointment = Appointment;

type PaginatedAppointments = {
  count: number;
  results: CrmAppointment[];
};

export function listAppointments(
  params: {
    from?: string;
    to?: string;
    client?: number | string;
    property?: number | string;
    status?: string;
  } = {},
) {
  return crmFetch<PaginatedAppointments>("appointments", {
    searchParams: params,
  });
}

export function createAppointment(body: {
  client: number;
  property?: number | null;
  start_time: string;
  end_time: string;
  meeting_type?: MeetingType | string;
  status?: AppointmentStatus | string;
  agent?: number;
}) {
  return crmFetch<CrmAppointment>("appointments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function updateAppointment(
  id: number,
  body: Partial<{
    client: number;
    property: number | null;
    start_time: string;
    end_time: string;
    meeting_type: MeetingType | string;
    status: AppointmentStatus | string;
  }>,
) {
  return crmFetch<CrmAppointment>(`appointments/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function deleteAppointment(id: number) {
  return crmFetch<void>(`appointments/${id}`, { method: "DELETE" });
}
