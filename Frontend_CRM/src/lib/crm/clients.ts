/** Wywołania API klientów, wymagań i dopasowań przez proxy Next (/api/crm/...) */

import { crmFetch } from "@/lib/crm/http";

export type CrmAgentOption = {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
  is_owner?: boolean;
};

export type CrmClientRequirement = {
  id: number;
  client: number;
  property_type: "flat" | "house" | "plot" | null;
  price_min: number | null;
  price_max: number | null;
  area_min: number | null;
  area_max: number | null;
  search_point: { type: "Point"; coordinates: [number, number] } | null;
  radius_km: number | null;
  areas?: { lat: number; lng: number; radius_km: number; label: string }[];
  locations: { city: string; district: string }[];
};

export type CrmClientListItem = {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  address_city: string;
  address_postal_code: string;
  address_street: string;
  address_house_number: string;
  is_buyer: boolean;
  is_seller: boolean;
  status: "lead" | "active" | "inactive" | "archived";
  assigned_agent: number | null;
  assigned_agent_name: string | null;
  notes: string;
  deleted_at: string | null;
  has_requirements: boolean;
  matches_count: number;
};

export type CrmClientDetail = CrmClientListItem & {
  requirements: CrmClientRequirement | null;
  deletion_pending?: boolean;
};

type MatchFeedback =
  "interested" | "not_interested" | "maybe" | "no_response" | "";

export type CrmMatch = {
  id: number;
  client: number;
  property: number;
  score: number;
  notified: boolean;
  emailed_at?: string | null;
  pdf_at?: string | null;
  feedback: string;
  client_name: string;
  property_title: string;
  property_price: number | null;
  property_city: string | null;
  property_type: string | null;
  property_area?: number | null;
  property_image_url?: string | null;
  property_transaction_type?: string | null;
  property_rooms?: number | null;
  req_price_min?: number | null;
  req_price_max?: number | null;
  req_area_min?: number | null;
  req_area_max?: number | null;
  req_property_type?: string | null;
  req_radius_km?: number | null;
};

type MatchingResult = {
  status: "completed" | "pending" | string;
  created: number;
  updated: number;
  skipped: number;
  detail?: string;
  match_ids: number[];
  matches?: CrmMatch[];
};

type Paginated<T> = { count: number; results: T[] };

export function listAgents() {
  return crmFetch<{ results: CrmAgentOption[] }>("agents");
}

export function listClientsFull(
  params: Record<string, string | number | boolean | null | undefined> = {},
) {
  return crmFetch<Paginated<CrmClientListItem>>("clients", {
    searchParams: params,
  });
}

export function getClient(id: number) {
  return crmFetch<CrmClientDetail>(`clients/${id}`);
}

export function createClient(body: unknown) {
  return crmFetch<CrmClientDetail>("clients", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function updateClient(id: number, body: unknown) {
  return crmFetch<CrmClientDetail>(`clients/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** Administrator usuwa od razu (odpowiedź jest pusta) */
export function softDeleteClient(id: number) {
  return crmFetch<{ pending_approval?: boolean; detail?: string } | undefined>(
    `clients/${id}`,
    { method: "DELETE" },
  );
}

export function saveClientRequirements(clientId: number, body: unknown) {
  return crmFetch<CrmClientRequirement>(`clients/${clientId}/requirements`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function runClientMatching(clientId: number) {
  return crmFetch<MatchingResult>(`clients/${clientId}/run-matching`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
}

export function listMatches(
  params: Record<string, string | number | boolean | null | undefined> = {},
) {
  return crmFetch<Paginated<CrmMatch>>("matches", { searchParams: params });
}

export function updateMatch(
  id: number,
  body: { notified?: boolean; feedback?: MatchFeedback | string },
) {
  return crmFetch<CrmMatch>(`matches/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** Wysyła klientowi e-mailem zaznaczone dopasowane oferty */
export function sendMatchesToClient(body: {
  match_ids: number[];
  message?: string;
}) {
  return crmFetch<{ sent: number; email: string }>("matches/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
