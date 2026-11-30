import { cookies } from "next/headers";
import { LOCALE_COOKIE, parseLocale, type Locale } from "./types";

/** Język z ciasteczka */
export async function getServerLocale(): Promise<Locale> {
  const jar = await cookies();
  return parseLocale(jar.get(LOCALE_COOKIE)?.value);
}
