/**
 * Wywołania API leadów przez proxy Next (/api/crm/...).
 */

import type { Lead, LeadStatus } from "@/types/crm";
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
  } = {},
) {
  return crmFetch<PaginatedLeads>("leads", { searchParams: params });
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

export function convertLead(id: number) {
  return crmFetch<{ lead: CrmLead; client: CrmClientDetail }>(
    `leads/${id}/convert`,
    { method: "POST" },
  );
}
