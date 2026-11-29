/**
 * Sesja CRM po stronie serwera: odczyt użytkownika i logowanie do Django.
 */

import { cookies, headers } from "next/headers";
import { ApiError, apiGet, apiPost } from "@/lib/core/api";
import { AUTH_COOKIES } from "@/lib/core/config";
import type { AuthUser } from "@/lib/auth/types";
import type { AuthLoginResponse } from "@/types";

export function requestHostFromHeaders(
  headerList: Headers | Awaited<ReturnType<typeof headers>>,
): string {
  return headerList.get("host") ?? "localhost:3000";
}

/** Zalogowany użytkownik z Django /api/auth/me/ (tylko serwer). */
export async function getCurrentUser(): Promise<AuthUser | null> {
  const jar = await cookies();
  const token = jar.get(AUTH_COOKIES.access)?.value;
  if (!token) return null;

  const h = await headers();
  const host = requestHostFromHeaders(h);

  try {
    return await apiGet<AuthUser>(host, "/api/auth/me/", {
      auth: true,
      token,
      revalidate: 0,
    });
  } catch (e) {
    if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
      return null;
    }
    return null;
  }
}

export async function loginWithPassword(
  host: string,
  email: string,
  password: string,
  turnstileToken?: string,
): Promise<AuthLoginResponse> {
  return apiPost<AuthLoginResponse>(
    host,
    "/api/auth/login/",
    { email, password, turnstile_token: turnstileToken },
    { auth: false },
  );
}
