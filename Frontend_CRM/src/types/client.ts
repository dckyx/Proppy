import type { SoftDelete } from "./common";

export type ClientStatus = "lead" | "active" | "inactive" | "archived";

/** Klient CRM */
export type Client = SoftDelete & {
  id: number;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  address_city?: string | null;
  address_postal_code?: string | null;
  address_street?: string | null;
  address_house_number?: string | null;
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
