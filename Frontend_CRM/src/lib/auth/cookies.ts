/**
 * Zapisywanie i czyszczenie tokenów JWT w ciasteczkach httpOnly.
 */

import { NextResponse } from "next/server";
import { AUTH_COOKIES } from "@/lib/core/config";

const ACCESS_MAX_AGE = 60 * 30; // 30 minut (odnawiane po cichu w proxy.ts)
const REFRESH_MAX_AGE = 60 * 60 * 24 * 7; // 7 dni

function cookieBase() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
  };
}

/** Zapis pary tokenów JWT w ciasteczkach httpOnly (dla hosta tenanta). */
export function setAuthCookies(
  response: NextResponse,
  tokens: { access: string; refresh: string },
) {
  response.cookies.set(AUTH_COOKIES.access, tokens.access, {
    ...cookieBase(),
    maxAge: ACCESS_MAX_AGE,
  });
  response.cookies.set(AUTH_COOKIES.refresh, tokens.refresh, {
    ...cookieBase(),
    maxAge: REFRESH_MAX_AGE,
  });
}

export function clearAuthCookies(response: NextResponse) {
  response.cookies.set(AUTH_COOKIES.access, "", {
    ...cookieBase(),
    maxAge: 0,
  });
  response.cookies.set(AUTH_COOKIES.refresh, "", {
    ...cookieBase(),
    maxAge: 0,
  });
}
