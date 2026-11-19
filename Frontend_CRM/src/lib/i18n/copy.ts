/**
 * Prosty wybór tekstów PL/EN przy komponencie.
 *
 *   const t = copy(locale, {
 *     pl: { title: "Wycena" },
 *     en: { title: "Valuation" },
 *   });
 */
import type { Locale } from "./types";

export function copy<Pl, En>(
  locale: Locale,
  messages: { pl: Pl; en: En },
): Pl | En {
  return locale === "en" ? messages.en : messages.pl;
}
