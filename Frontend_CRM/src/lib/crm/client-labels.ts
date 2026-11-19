/** Etykiety klientów — mapy PL/EN. */

import { copy, DEFAULT_LOCALE, type Locale } from "@/lib/i18n";
import type { ClientStatus } from "@/types";

const STATUS = {
  pl: {
    lead: "Lead",
    active: "Aktywny",
    inactive: "Nieaktywny",
    archived: "Archiwum",
  },
  en: {
    lead: "Lead",
    active: "Active",
    inactive: "Inactive",
    archived: "Archived",
  },
} as const satisfies Record<Locale, Record<ClientStatus, string>>;

const MATCH_FEEDBACK = {
  pl: {
    interested: "Zainteresowany",
    not_interested: "Odrzucone",
    maybe: "Może",
    no_response: "Brak odpowiedzi",
  },
  en: {
    interested: "Interested",
    not_interested: "Not interested",
    maybe: "Maybe",
    no_response: "No response",
  },
} as const;

export const CLIENT_STATUS_LABELS = STATUS.pl;
export const MATCH_FEEDBACK_LABELS: Record<string, string> = {
  ...MATCH_FEEDBACK.pl,
  "": "-",
};

export function clientStatusLabels(locale: Locale = DEFAULT_LOCALE) {
  return copy(locale, STATUS);
}

export function matchFeedbackLabels(locale: Locale = DEFAULT_LOCALE) {
  return { ...copy(locale, MATCH_FEEDBACK), "": "-" };
}

export function clientStatusTone(status: string): string {
  switch (status) {
    case "active":
      return "bg-emerald-500/10 text-emerald-800";
    case "lead":
      return "bg-sky-500/10 text-sky-900";
    case "inactive":
      return "bg-foreground/8 text-foreground/55";
    case "archived":
      return "bg-amber-500/10 text-amber-900";
    default:
      return "bg-primary/8 text-primary";
  }
}

export function matchScoreTone(score: number): string {
  if (score >= 75) return "text-emerald-700 dark:text-emerald-400";
  if (score >= 50) return "text-amber-800 dark:text-amber-300";
  return "text-foreground/55 dark:text-foreground/60";
}
