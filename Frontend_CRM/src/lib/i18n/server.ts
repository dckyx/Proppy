import { cookies } from "next/headers";
import { LOCALE_COOKIE, parseLocale, type Locale } from "./types";

/** Locale z ciasteczka — do SSR (layouty, metadane). */
export async function getServerLocale(): Promise<Locale> {
  const jar = await cookies();
  return parseLocale(jar.get(LOCALE_COOKIE)?.value);
}
