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
    /** Kalendarz wybranego agenta (id) albo całego zespołu ("all", admin). */
    agent?: number | string;
  } = {},
) {
  return crmFetch<PaginatedAppointments>("appointments", {
    searchParams: params,
  });
}

/** Pola spotkania pozyskowego (oferta spoza CRM, adres, kontakt do właściciela). */
export type AcquisitionFields = Partial<{
  external_offer_url: string;
  address: string;
  contact_name: string;
  contact_phone: string;
  contact_email: string;
  /** Opis / notatki (wszystkie rodzaje spotkań). */
  description: string;
  /** Inni agenci zaproszeni na spotkanie. */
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
    /** Wyślij klientowi e-mail z terminem zaraz po zapisaniu. */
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

/** Wysyła (lub ponawia) klientowi e-mail z terminem spotkania. */
export function notifyAppointmentClient(id: number) {
  return crmFetch<CrmAppointment>(`appointments/${id}/notify-client`, {
    method: "POST",
  });
}

/** Adres subskrypcji kalendarza zalogowanego (względny, np. /api/calendar/feed/<token>.ics). */
export function getCalendarFeed() {
  return crmFetch<{ path: string }>("calendar/feed");
}

/** Odnawia link subskrypcji; stary przestaje działać. */
export function regenerateCalendarFeed() {
  return crmFetch<{ path: string }>("calendar/feed", { method: "POST" });
}
