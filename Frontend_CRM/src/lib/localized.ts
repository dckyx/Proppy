/**
 * Dwujęzyczne teksty w układzie strony (PL / EN).
 *
 * W JSON zapisujemy { pl, en }. Stary format (goly string) migrujemy
 * przy wczytaniu — obie wersje dostają ten sam tekst.
 */
import type { Locale } from "@/lib/i18n";

export type LocalizedString = {
  pl: string;
  en: string;
};

/** Skrót do tworzenia pola dwujęzycznego w domyślnych modułach. */
export function L(pl: string, en?: string): LocalizedString {
  return { pl, en: en ?? pl };
}

function isLocalizedString(value: unknown): value is LocalizedString {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    typeof (value as { pl?: unknown }).pl === "string"
  );
}

/** String lub obiekt → zawsze { pl, en }. */
export function toLocalized(value: unknown): LocalizedString {
  if (typeof value === "string") return { pl: value, en: value };
  if (isLocalizedString(value)) {
    return {
      pl: value.pl ?? "",
      en: typeof value.en === "string" ? value.en : (value.pl ?? ""),
    };
  }
  return { pl: "", en: "" };
}

/**
 * Tekst dla bieżącego języka. Gdy brak tłumaczenia — druga wersja
 * (lepiej coś pokazać niż pustkę).
 */
export function resolveLocalized(value: unknown, locale: Locale): string {
  const loc = toLocalized(value);
  const primary = locale === "en" ? loc.en : loc.pl;
  if (primary.trim()) return primary;
  return locale === "en" ? loc.pl : loc.en;
}

/** Ustawia jedną wersję językową, zachowując drugą. */
export function setLocalized(
  value: unknown,
  locale: Locale,
  next: string,
): LocalizedString {
  const base = toLocalized(value);
  return { ...base, [locale]: next };
}
