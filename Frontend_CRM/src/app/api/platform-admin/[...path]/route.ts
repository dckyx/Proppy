/**
 * BFF panelu administratora platformy -> Django /api/platform/admin/*.
 *
 * Sesja (token po zalogowaniu passkeyem) leży w ciasteczku httpOnly, więc skrypt na stronie
 * nigdy jej nie widzi. Dostępne tylko na domenie głównej platformy - na domenach biur
 * odpowiada 404, jakby trasy nie było.
 */

import { CLIENT_IP_HEADER, clientIpFrom } from "@/lib/core/client-ip";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { API_INTERNAL_URL } from "@/lib/core/config";
import { requestHostFromHeaders } from "@/lib/auth/session";
import { parseHost } from "@/lib/core/host";

export const dynamic = "force-dynamic";

const SESSION_COOKIE = "pa_session";
const NO_STORE = { "Cache-Control": "no-store" };

type RouteContext = { params: Promise<{ path: string[] }> };

const isSafeSegment = (s: string) =>
  s !== "" && s !== "." && s !== ".." && !/[\\/\u0000]/.test(s);

function sameOrigin(request: Request, host: string): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false; // zmiany tylko z przeglądarki, z tej samej witryny
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

async function handle(request: Request, context: RouteContext) {
  const host = requestHostFromHeaders(request.headers);
  if (parseHost(host).kind !== "saas") {
    return new NextResponse(null, { status: 404 });
  }
  const method = request.method.toUpperCase();
  if (method !== "GET" && !sameOrigin(request, host)) {
    return NextResponse.json(
      { detail: "Niedozwolone źródło żądania." },
      { status: 403 },
    );
  }

  const { path } = await context.params;
  const segments = path ?? [];
  if (!segments.every(isSafeSegment)) {
    return NextResponse.json(
      { detail: "Nieprawidłowa ścieżka." },
      { status: 400 },
    );
  }
  const route = segments.join("/");

  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const ip = clientIpFrom(request.headers);
  if (ip) headers[CLIENT_IP_HEADER] = ip;

  let body: string | undefined;
  if (method !== "GET" && method !== "DELETE") {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(await request.json().catch(() => ({})));
  }

  let res: Response;
  try {
    res = await fetch(`${API_INTERNAL_URL}/api/platform/admin/${route}/`, {
      method,
      headers,
      body,
      cache: "no-store",
    });
  } catch {
    return NextResponse.json(
      { detail: "Backend niedostępny." },
      { status: 502 },
    );
  }

  if (res.status === 204)
    return new NextResponse(null, { status: 204, headers: NO_STORE });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;

  // Logowanie: token trafia do ciasteczka, nie do przeglądarki.
  if (
    (route === "login/verify" || route === "login/enroll") &&
    res.ok &&
    typeof data.token === "string"
  ) {
    const response = NextResponse.json({ ok: true }, { headers: NO_STORE });
    response.cookies.set(SESSION_COOKIE, data.token, {
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: Number(data.expires_in) || 1800,
    });
    return response;
  }
  const response = NextResponse.json(data, {
    status: res.status,
    headers: NO_STORE,
  });
  if (route === "logout" || (res.status === 403 && token)) {
    response.cookies.delete(SESSION_COOKIE);
  }
  return response;
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
