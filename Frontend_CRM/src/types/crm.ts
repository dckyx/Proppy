/** Status leada — zgodny z walidacją API CRM. */
export type LeadStatus =
  "new" | "contacted" | "qualified" | "converted" | "lost";

/** Lead ze strony publicznej / skrzynki CRM (pola = model Django). */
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
  /** Skąd lead: strona biura albo ręczne wpisanie. */
  source?: LeadSource;
  /** Klient utworzony z tego leada (po konwersji albo umówieniu spotkania). */
  client?: number | null;
  /** Opiekun leada = opiekun oferty, na którą lead przyszedł. */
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

/** Spotkanie CRM (pola = model Django). */
export type Appointment = {
  id: number;
  agent: number;
  /** Puste tylko przy spotkaniu pozyskowym z kimś spoza bazy klientów. */
  client: number | null;
  property: number | null;
  start_time: string;
  end_time: string;
  meeting_type: MeetingType | string;
  status: AppointmentStatus | string;
  agent_name?: string | null;
  client_name?: string | null;
  property_title?: string | null;
  /** Spotkanie pozyskowe: oferta spoza CRM, adres i kontakt do właściciela. */
  external_offer_url?: string;
  address?: string;
  contact_name?: string;
  contact_phone?: string;
  contact_email?: string;
  /** Opis / notatki do spotkania (wewnętrzne). */
  description?: string;
  /** Inni agenci zaproszeni na spotkanie. */
  attendees?: number[];
  attendee_names?: string[];
  /** Kiedy klient dostał e-mail o terminie (null = nie dostał). */
  client_notified_at?: string | null;
  /** Tylko w odpowiedzi na utworzenie z notify_client: czy e-mail wyszedł. */
  client_email_sent?: boolean | null;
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
