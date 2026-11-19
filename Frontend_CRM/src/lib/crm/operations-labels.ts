/** Etykiety wyceny i portali — mapy PL/EN. */

import { copy, DEFAULT_LOCALE, LOCALE_TAG, type Locale } from "@/lib/i18n";
import type { JobStatus, PortalExportStatus } from "@/types/ops";

const JOB = {
  pl: {
    pending: "Oczekuje",
    running: "W toku",
    succeeded: "Gotowe",
    failed: "Błąd",
  },
  en: {
    pending: "Pending",
    running: "Running",
    succeeded: "Succeeded",
    failed: "Failed",
  },
} as const satisfies Record<Locale, Record<JobStatus, string>>;

const PORTAL = {
  pl: {
    pending: "Oczekuje",
    syncing: "Synchronizacja",
    synced: "Zsynchronizowano",
    error: "Błąd",
    disabled: "Wyłączono",
  },
  en: {
    pending: "Pending",
    syncing: "Syncing",
    synced: "Synced",
    error: "Error",
    disabled: "Disabled",
  },
} as const satisfies Record<Locale, Record<PortalExportStatus, string>>;

export const JOB_STATUS_LABELS = JOB.pl;
export const PORTAL_STATUS_LABELS = PORTAL.pl;

export function jobStatusLabels(locale: Locale = DEFAULT_LOCALE) {
  return copy(locale, JOB);
}
export function portalStatusLabels(locale: Locale = DEFAULT_LOCALE) {
  return copy(locale, PORTAL);
}

export function jobStatusTone(status: string): string {
  switch (status) {
    case "pending":
      return "bg-primary/8 text-foreground/65";
    case "running":
      return "bg-accent/30 text-primary";
    case "succeeded":
      return "bg-emerald-100 text-emerald-800";
    case "failed":
      return "bg-red-100 text-red-800";
    default:
      return "bg-primary/8 text-foreground/60";
  }
}

export function portalStatusTone(status: string): string {
  switch (status) {
    case "pending":
      return "bg-primary/8 text-foreground/65";
    case "syncing":
      return "bg-accent/30 text-primary";
    case "synced":
      return "bg-emerald-100 text-emerald-800";
    case "error":
      return "bg-red-100 text-red-800";
    case "disabled":
      return "bg-foreground/10 text-foreground/45";
    default:
      return "bg-primary/8 text-foreground/60";
  }
}

export function formatM2Price(
  value: number | string | null | undefined,
  currency = "PLN",
  locale: Locale = DEFAULT_LOCALE,
): string {
  if (value == null || value === "") return "-";
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value);
  return `${n.toLocaleString(LOCALE_TAG[locale], {
    maximumFractionDigits: 0,
  })} ${currency}/m²`;
}
