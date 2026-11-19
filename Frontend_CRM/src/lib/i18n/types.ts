/**
 * Lekka lokalizacja PL/EN (bez next-intl).
 *
 * Preferencja w ciasteczku `app_locale` — działa na CRM, stronie biura i SaaS.
 * Treść edytowalnych modułów WWW zostaje po stronie biura (piszą w swoim języku);
 * tłumaczymy „chrome” UI: nawigację, stopki, formularze, etykiety statusów.
 */

export const LOCALES = ["pl", "en"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "pl";
export const LOCALE_COOKIE = "app_locale";

/** BCP 47 — do Intl (daty, ceny). */
export const LOCALE_TAG: Record<Locale, string> = {
  pl: "pl-PL",
  en: "en-GB",
};

export const LOCALE_LABELS: Record<Locale, string> = {
  pl: "Polski",
  en: "English",
};

/** Skróty na przełączniku języka (bez flag). */
export const LOCALE_SHORT: Record<Locale, string> = {
  pl: "PL",
  en: "ENG",
};

function isLocale(value: unknown): value is Locale {
  return value === "pl" || value === "en";
}

export function parseLocale(value: string | null | undefined): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}
