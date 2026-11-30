/** Prosty wybór tekstów PL i EN przy komponencie */
import type { Locale } from "./types";

export function copy<Pl, En>(
  locale: Locale,
  messages: { pl: Pl; en: En },
): Pl | En {
  return locale === "en" ? messages.en : messages.pl;
}
