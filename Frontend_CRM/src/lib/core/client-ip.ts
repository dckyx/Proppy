/** Adres IP odwiedzającego, przekazywany do Django w nagłówku X-Client-IP */
import { headers } from "next/headers";

export const CLIENT_IP_HEADER = "X-Client-IP";

export function clientIpFrom(h: Headers): string {
  const cf = h.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const forwarded = h.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded.split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length) return parts[parts.length - 1];
  }
  return "";
}

/** Nagłówek z IP bieżącego żądania (poza żądaniem jest to pusty obiekt) */
export async function clientIpHeaders(): Promise<Record<string, string>> {
  try {
    const ip = clientIpFrom(await headers());
    return ip ? { [CLIENT_IP_HEADER]: ip } : {};
  } catch {
    return {};
  }
}
