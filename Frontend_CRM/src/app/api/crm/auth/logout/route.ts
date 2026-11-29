import { NextResponse } from "next/server";
import { clearAuthCookies } from "@/lib/auth/cookies";
import { apiPost } from "@/lib/core/api";
import { requestHostFromHeaders } from "@/lib/auth/session";

/** BFF: wyczyść ciasteczka JWT. */
export async function POST(request: Request) {
  const host = requestHostFromHeaders(request.headers);
  try {
    await apiPost(host, "/api/auth/logout/", {}, { auth: false });
  } catch {
    // Wystarczy wyczyścić ciasteczka w przeglądarce.
  }
  const response = NextResponse.json({ ok: true });
  clearAuthCookies(response);
  return response;
}
