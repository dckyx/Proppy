/**
 * Wywołania API leadów przez proxy Next (/api/crm/...).
 */

import type { Appointment, Lead, LeadSource, LeadStatus } from "@/types/crm";
import type { CrmClientDetail } from "@/lib/crm/clients";
import { crmFetch } from "@/lib/crm/http";

export type CrmLead = Lead;

type PaginatedLeads = {
  count: number;
  results: CrmLead[];
};

export function listLeads(
  params: {
    status?: string;
    q?: string;
    property?: number | string;
    agent?: "me" | number | string;
  } = {},
) {
  return crmFetch<PaginatedLeads>("leads", { searchParams: params });
}

/** Ręczne dodanie leada (np. klient zadzwonił do biura). */
export function createLead(body: {
  property: number;
  name: string;
  phone?: string;
  email?: string;
  message?: string;
  source: LeadSource;
}) {
  return crmFetch<CrmLead>("leads", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, status: "new" }),
  });
}

export function updateLead(
  id: number,
  body: Partial<{
    status: LeadStatus | string;
    name: string;
    email: string;
    phone: string;
    message: string;
    property: number;
  }>,
) {
  return crmFetch<CrmLead>(`leads/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** Usuwa zrealizowany (skonwertowany) lead; klient utworzony z niego zostaje. */
export function deleteLead(id: number) {
  return crmFetch<void>(`leads/${id}`, { method: "DELETE" });
}

export function convertLead(id: number) {
  return crmFetch<{ lead: CrmLead; client: CrmClientDetail }>(
    `leads/${id}/convert`,
    { method: "POST" },
  );
}

/**
 * Umawia spotkanie z autorem leada. Jeśli lead nie jest jeszcze klientem,
 * backend tworzy klienta; opcjonalnie wysyła mu e-mail z terminem.
 */
export function scheduleLeadMeeting(
  id: number,
  body: {
    start_time: string;
    end_time: string;
    meeting_type: "viewing" | "meeting" | "call";
    notify_client?: boolean;
  },
) {
  return crmFetch<{ lead: CrmLead; client: number; appointment: Appointment }>(
    `leads/${id}/schedule`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}
