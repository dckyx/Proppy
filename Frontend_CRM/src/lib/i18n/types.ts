/** Prosta obsługa języków PL i EN (bez next-intl) */

export const LOCALES = ["pl", "en"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "pl";
export const LOCALE_COOKIE = "app_locale";

/** Kod języka w formacie BCP 47 */
export const LOCALE_TAG: Record<Locale, string> = {
  pl: "pl-PL",
  en: "en-GB",
};

export const LOCALE_LABELS: Record<Locale, string> = {
  pl: "Polski",
  en: "English",
};

/** Skróty na przełączniku języka (bez flag) */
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
