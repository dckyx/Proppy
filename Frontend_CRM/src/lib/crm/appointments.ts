/** Wywołania API spotkań w CRM przez proxy Next (/api/crm/...) */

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
    agent?: number | string;
  } = {},
) {
  return crmFetch<PaginatedAppointments>("appointments", {
    searchParams: params,
  });
}

/** Pola spotkania w sprawie pozyskania oferty */
export type AcquisitionFields = Partial<{
  external_offer_url: string;
  address: string;
  contact_name: string;
  contact_phone: string;
  contact_email: string;
  description: string;
  attendees: number[];
}>;

export function createAppointment(
  body: {
    client: number | null;
    property?: number | null;
    start_time: string;
    end_time: string;
    meeting_type?: MeetingType | string;
    status?: AppointmentStatus | string;
    agent?: number;
    notify_client?: boolean;
  } & AcquisitionFields,
) {
  return crmFetch<CrmAppointment>("appointments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function updateAppointment(
  id: number,
  body: Partial<
    {
      client: number | null;
      property: number | null;
      start_time: string;
      end_time: string;
      meeting_type: MeetingType | string;
      status: AppointmentStatus | string;
    } & AcquisitionFields
  >,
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

/** Wysyła (albo ponawia) klientowi e-mail z terminem spotkania */
export function notifyAppointmentClient(id: number) {
  return crmFetch<CrmAppointment>(`appointments/${id}/notify-client`, {
    method: "POST",
  });
}

/** Adres subskrypcji kalendarza zalogowanego użytkownika */
export function getCalendarFeed() {
  return crmFetch<{ path: string }>("calendar/feed");
}

/** Odnawia link subskrypcji */
export function regenerateCalendarFeed() {
  return crmFetch<{ path: string }>("calendar/feed", { method: "POST" });
}
