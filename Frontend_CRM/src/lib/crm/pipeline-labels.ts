/** Podpisy lejka sprzedaży */

import { copy, DEFAULT_LOCALE, LOCALE_TAG, type Locale } from "@/lib/i18n";
import type {
  AppointmentStatus,
  LeadStatus,
  MeetingType,
  ViewingStatus,
} from "@/types/crm";

const LEAD = {
  pl: {
    new: "Nowy",
    contacted: "Kontakt",
    qualified: "Zakwalifikowany",
    converted: "Skonwertowany",
    lost: "Utracony",
  },
  en: {
    new: "New",
    contacted: "Contacted",
    qualified: "Qualified",
    converted: "Converted",
    lost: "Lost",
  },
} as const satisfies Record<Locale, Record<LeadStatus, string>>;

const MEETING = {
  pl: {
    viewing: "Oględziny",
    meeting: "Spotkanie",
    call: "Telefon",
    other: "Inne",
    acquisition: "Pozyskowe",
  },
  en: {
    viewing: "Viewing",
    meeting: "Meeting",
    call: "Call",
    other: "Other",
    acquisition: "Acquisition",
  },
} as const satisfies Record<Locale, Record<MeetingType, string>>;

const APPOINTMENT = {
  pl: {
    scheduled: "Zaplanowane",
    completed: "Zakończone",
    cancelled: "Anulowane",
    no_show: "Nieobecność",
  },
  en: {
    scheduled: "Scheduled",
    completed: "Completed",
    cancelled: "Cancelled",
    no_show: "No-show",
  },
} as const satisfies Record<Locale, Record<AppointmentStatus, string>>;

const VIEWING = {
  pl: {
    scheduled: "Zaplanowane",
    completed: "Odbyte",
    cancelled: "Anulowane",
    offer: "Oferta",
  },
  en: {
    scheduled: "Scheduled",
    completed: "Completed",
    cancelled: "Cancelled",
    offer: "Offer",
  },
} as const satisfies Record<Locale, Record<ViewingStatus, string>>;

export const LEAD_STATUS_LABELS = LEAD.pl;
export const LEAD_STATUSES = Object.keys(LEAD.pl) as LeadStatus[];
export const MEETING_TYPE_LABELS = MEETING.pl;
export const APPOINTMENT_STATUS_LABELS = APPOINTMENT.pl;
export const VIEWING_STATUS_LABELS = VIEWING.pl;

export function leadStatusLabels(locale: Locale = DEFAULT_LOCALE) {
  return copy(locale, LEAD);
}
export function meetingTypeLabels(locale: Locale = DEFAULT_LOCALE) {
  return copy(locale, MEETING);
}
export function appointmentStatusLabels(locale: Locale = DEFAULT_LOCALE) {
  return copy(locale, APPOINTMENT);
}
export function viewingStatusLabels(locale: Locale = DEFAULT_LOCALE) {
  return copy(locale, VIEWING);
}

export function leadStatusTone(status: string): string {
  switch (status) {
    case "new":
      return "bg-accent/25 text-primary";
    case "contacted":
      return "bg-primary/10 text-primary";
    case "qualified":
      return "bg-emerald-100 text-emerald-800";
    case "converted":
      return "bg-emerald-200 text-emerald-900";
    case "lost":
      return "bg-red-100 text-red-800";
    default:
      return "bg-primary/8 text-foreground/70";
  }
}

export function formatDateTime(
  iso: string | null | undefined,
  locale: Locale = DEFAULT_LOCALE,
): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(LOCALE_TAG[locale], {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Data i godzina w strefie Europe/Warsaw (niezależnie od strefy przeglądarki) */
export function formatDateTimeWarsaw(
  iso: string | null | undefined,
  locale: Locale = DEFAULT_LOCALE,
): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(LOCALE_TAG[locale], {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Warsaw",
  });
}

export function toLocalInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromLocalInputValue(local: string): string {
  return new Date(local).toISOString();
}

export function plural(
  count: number,
  [one, few, many]: [string, string, string],
  locale: Locale = DEFAULT_LOCALE,
): string {
  const rule = new Intl.PluralRules(LOCALE_TAG[locale]).select(count);
  const word = rule === "one" ? one : rule === "few" ? few : many;
  return `${count} ${word}`;
}

export function formatRelativeTime(
  iso: string | null | undefined,
  locale: Locale = DEFAULT_LOCALE,
): string {
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "-";

  const fmt = new Intl.RelativeTimeFormat(LOCALE_TAG[locale], {
    numeric: "auto",
  });
  const seconds = Math.round((date.getTime() - Date.now()) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 45) return locale === "en" ? "just now" : "przed chwilą";
  if (abs < 3600) return fmt.format(Math.round(seconds / 60), "minute");
  if (abs < 86_400) return fmt.format(Math.round(seconds / 3600), "hour");
  if (abs < 7 * 86_400) return fmt.format(Math.round(seconds / 86_400), "day");
  return date.toLocaleDateString(LOCALE_TAG[locale], {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
