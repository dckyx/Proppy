import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { ApiError, apiPost } from "@/lib/core/api";
import { AUTH_COOKIES } from "@/lib/core/config";
import { clearAuthCookies } from "@/lib/auth/cookies";
import { requestHostFromHeaders } from "@/lib/auth/session";

/**
 * BFF: zmiana hasła z profilu. Backend wysyła nowe hasło tymczasowe na
 * prywatny adres; po sukcesie czyścimy ciasteczka (użytkownik jest wylogowany).
 */
export async function POST(request: Request) {
  const jar = await cookies();
  const token = jar.get(AUTH_COOKIES.access)?.value;
  if (!token) {
    return NextResponse.json({ detail: "Unauthenticated" }, { status: 401 });
  }

  try {
    await apiPost(
      requestHostFromHeaders(request.headers),
      "/api/auth/request-password-change/",
      {},
      { auth: true, token },
    );
    const response = NextResponse.json({ ok: true });
    clearAuthCookies(response);
    return response;
  } catch (e) {
    if (e instanceof ApiError) {
      return NextResponse.json({ detail: e.message }, { status: e.status });
    }
    return NextResponse.json(
      { detail: "Nie udało się wysłać nowego hasła." },
      { status: 502 },
    );
  }
}
