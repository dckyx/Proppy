/** Dwujęzyczne teksty w układzie strony (PL i EN) */
import type { Locale } from "@/lib/i18n";

export type LocalizedString = {
  pl: string;
  en: string;
};

/** Skrót do tworzenia pola dwujęzycznego w domyślnych modułach */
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

/** Zamienia tekst albo obiekt zawsze na { pl, en } */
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

/** Tekst dla bieżącego języka */
export function resolveLocalized(value: unknown, locale: Locale): string {
  const loc = toLocalized(value);
  const primary = locale === "en" ? loc.en : loc.pl;
  if (primary.trim()) return primary;
  return locale === "en" ? loc.pl : loc.en;
}

/** Ustawia jedną wersję językową i zostawia drugą bez zmian */
export function setLocalized(
  value: unknown,
  locale: Locale,
  next: string,
): LocalizedString {
  const base = toLocalized(value);
  return { ...base, [locale]: next };
}
