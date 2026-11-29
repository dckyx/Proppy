/**
 * Ciche odnowienie krótkiego tokenu dostępu na podstawie tokenu odświeżania.
 * Wywoływane w proxy.ts, gdy ciasteczko dostępu wygasło, a odświeżające jeszcze żyje.
 */
import { API_INTERNAL_URL, TENANT_HOST_HEADER } from "@/lib/core/config";

export async function refreshAccessToken(
  tenantHost: string,
  refreshToken: string,
): Promise<string | null> {
  try {
    const res = await fetch(`${API_INTERNAL_URL}/api/auth/refresh/`, {
      method: "POST",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        [TENANT_HOST_HEADER]: tenantHost.split(":")[0],
        "X-Forwarded-Host": tenantHost.split(":")[0],
      },
      body: JSON.stringify({ refresh: refreshToken }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { access?: string };
    return typeof data.access === "string" ? data.access : null;
  } catch {
    return null;
  }
}
