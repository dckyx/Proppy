/**
 * Wywołania API oględzin CRM przez proxy Next (/api/crm/...).
 */

import type { PropertyViewing, ViewingStatus } from "@/types/crm";
import { crmFetch } from "@/lib/crm/http";

export type CrmViewing = PropertyViewing;

type PaginatedViewings = {
  count: number;
  results: CrmViewing[];
};

export function listViewings(
  params: {
    property?: number | string;
    client?: number | string;
    status?: string;
  } = {},
) {
  return crmFetch<PaginatedViewings>("viewings", { searchParams: params });
}

export function getViewing(id: number) {
  return crmFetch<CrmViewing>(`viewings/${id}`);
}

export function createViewing(body: {
  property: number;
  client: number;
  viewing_date: string;
  client_feedback?: string;
  status?: ViewingStatus | string;
  price_offered?: number | null;
  agent?: number;
  duration_minutes?: number;
}) {
  return crmFetch<CrmViewing>("viewings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function updateViewing(
  id: number,
  body: Partial<{
    client: number;
    viewing_date: string;
    client_feedback: string;
    status: ViewingStatus | string;
    price_offered: number | null;
    duration_minutes: number;
  }>,
) {
  return crmFetch<CrmViewing>(`viewings/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function deleteViewing(id: number) {
  return crmFetch<void>(`viewings/${id}`, { method: "DELETE" });
}
