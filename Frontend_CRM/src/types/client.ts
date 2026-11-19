import type { SoftDelete } from "./common";

export type ClientStatus = "lead" | "active" | "inactive" | "archived";

/** Klient CRM — pola zgodne z API Django. */
export type Client = SoftDelete & {
  id: number;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  is_buyer: boolean;
  is_seller: boolean;
  status: ClientStatus;
  assigned_agent: number | null;
  assigned_agent_name?: string | null;
  notes: string | null;
  has_requirements?: boolean;
  matches_count?: number;
};

export type ClientSummary = Pick<
  Client,
  "id" | "first_name" | "last_name" | "email" | "phone"
>;
