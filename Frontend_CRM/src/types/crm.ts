/** Status leada — zgodny z walidacją API CRM. */
export type LeadStatus =
  "new" | "contacted" | "qualified" | "converted" | "lost";

/** Lead ze strony publicznej / skrzynki CRM (pola = model Django). */
export type Lead = {
  id: number;
  property: number;
  property_title?: string | null;
  name: string;
  email: string;
  phone: string;
  message: string;
  status: LeadStatus | string;
};

export type AppointmentStatus =
  "scheduled" | "completed" | "cancelled" | "no_show";

export type MeetingType = "viewing" | "meeting" | "call" | "other";

/** Spotkanie CRM (pola = model Django). */
export type Appointment = {
  id: number;
  agent: number;
  client: number;
  property: number | null;
  start_time: string;
  end_time: string;
  meeting_type: MeetingType | string;
  status: AppointmentStatus | string;
  agent_name?: string | null;
  client_name?: string | null;
  property_title?: string | null;
  /** Wpis w dzienniku oględzin powiązany z tym terminem. */
  viewing?: number | null;
};

/** Zadanie CRM (pola = model Django). */
export type Task = {
  id: number;
  title: string;
  description: string;
  due_date: string | null;
  is_completed: boolean;
  agent: number;
  client: number | null;
  property: number | null;
  agent_name?: string | null;
  client_name?: string | null;
  property_title?: string | null;
};

export type ViewingStatus = "scheduled" | "completed" | "cancelled" | "offer";

/** Oględziny oferty (pola = model Django). */
export type PropertyViewing = {
  id: number;
  property: number;
  client: number;
  agent: number;
  viewing_date: string;
  client_feedback: string;
  status: ViewingStatus | string;
  price_offered: number | null;
  agent_name?: string | null;
  client_name?: string | null;
  property_title?: string | null;
  /** Termin w kalendarzu (synchronizowany z oględzinami). */
  appointment?: number | null;
  end_time?: string | null;
};

export type CommissionType = "percent" | "fixed";

export type ContractType = "exclusive" | "open" | "rent" | "other";
export type ContractClientRole = "buyer" | "seller";
export type ContractStatus = "draft" | "active" | "completed" | "cancelled";

/** Umowa pośrednictwa (pola = model Django AgencyContract). */
export type AgencyContract = {
  id: number;
  agent: number;
  client: number;
  property: number | null;
  contract_type: ContractType | string;
  client_role: ContractClientRole | string;
  commission_type: CommissionType | string;
  commission_value: number;
  start_date: string;
  end_date: string | null;
  status: ContractStatus | string;
  /** Adres do pobrania pliku umowy (pusty, gdy brak pliku). */
  file_url: string;
  file_name: string;
  agent_name?: string | null;
  client_name?: string | null;
  property_title?: string | null;
  allowed_transitions?: string[];
};
