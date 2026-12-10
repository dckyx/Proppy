/** Status leada */
export type LeadStatus =
  "new" | "contacted" | "qualified" | "converted" | "lost";

/** Lead ze strony publicznej i skrzynki CRM (pola jak w modelu Django) */
export type LeadSource = "website" | "phone" | "office" | "other";

export type Lead = {
  id: number;
  property: number;
  property_title?: string | null;
  name: string;
  email: string;
  phone: string;
  message: string;
  status: LeadStatus | string;
  source?: LeadSource;
  client?: number | null;
  agent?: number | null;
  agent_name?: string | null;
};

export type AppointmentStatus =
  "scheduled" | "completed" | "cancelled" | "no_show";

export type MeetingType =
  | "viewing"
  | "meeting"
  | "call"
  | "other"
  | "acquisition";

/** Spotkanie CRM (pola jak w modelu Django) */
export type Appointment = {
  id: number;
  agent: number;
  client: number | null;
  property: number | null;
  start_time: string;
  end_time: string;
  meeting_type: MeetingType | string;
  status: AppointmentStatus | string;
  agent_name?: string | null;
  client_name?: string | null;
  property_title?: string | null;
  external_offer_url?: string;
  address?: string;
  contact_name?: string;
  contact_phone?: string;
  contact_email?: string;
  description?: string;
  attendees?: number[];
  attendee_names?: string[];
  client_notified_at?: string | null;
  client_email_sent?: boolean | null;
  viewing?: number | null;
};

/** Zadanie CRM (pola jak w modelu Django) */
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

/** Oględziny oferty (pola jak w modelu Django) */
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
  appointment?: number | null;
  end_time?: string | null;
};

export type CommissionType = "percent" | "fixed";

export type ContractType = "exclusive" | "open" | "rent" | "other";
export type ContractClientRole = "buyer" | "seller";
export type ContractStatus = "draft" | "active" | "completed" | "cancelled";

/** Umowa pośrednictwa (pola jak w modelu Django AgencyContract) */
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
  file_url: string;
  file_name: string;
  file_size?: number | null;
  file_uploaded_at?: string | null;
  file_uploaded_by?: number | null;
  file_uploaded_by_name?: string | null;
  file_modified_at?: string | null;
  file_modified_by?: number | null;
  file_modified_by_name?: string | null;
  agent_name?: string | null;
  client_name?: string | null;
  property_title?: string | null;
  allowed_transitions?: string[];
};
