import { NextResponse } from "next/server";
import { ApiError, apiPost } from "@/lib/core/api";
import { setAuthCookies } from "@/lib/auth/cookies";
import { requestHostFromHeaders } from "@/lib/auth/session";

/**
 * Wejście administratora platformy do CRM biura: jednorazowy kod z panelu platformy
 * (POST agencies/<id>/enter) wymieniany na sesję ukrytego operatora.
 */
export async function GET(request: Request) {
  const hostHeader = request.headers.get("host") ?? "localhost";
  const proto = request.headers.get("x-forwarded-proto") ?? "http";
  const origin = `${proto}://${hostHeader}`;
  const code = new URL(request.url).searchParams.get("code") ?? "";

  const fail = () => {
    const url = new URL("/crm/login", origin);
    url.searchParams.set("enter", "failed");
    return NextResponse.redirect(url);
  };
  if (!code) return fail();

  try {
    const data = await apiPost<{ access: string; refresh: string }>(
      requestHostFromHeaders(request.headers),
      "/api/auth/platform-enter/",
      { code },
      { auth: false },
    );
    const response = NextResponse.redirect(new URL("/crm", origin));
    setAuthCookies(response, { access: data.access, refresh: data.refresh });
    return response;
  } catch (e) {
    if (!(e instanceof ApiError)) console.error("platform-enter failed", e);
    return fail();
  }
}
