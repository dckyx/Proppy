/**
 * Pobieranie prywatnych plików z Django (raport PDF wyceny, skan umowy).
 *
 * Pliki są dostępne tylko po zalogowaniu. Ta trasa dokłada token z ciasteczka
 * i przekazuje plik do przeglądarki, więc wystarczy zwykły link <a href>.
 * Przykład: /api/crm/download/contracts/12/file → Django /api/crm/contracts/12/file/
 */

import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { apiFetchRaw } from "@/lib/core/api";
import { AUTH_COOKIES } from "@/lib/core/config";
import { requestHostFromHeaders } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const ALLOWED_PATHS = [/^valuations\/\d+\/pdf$/, /^contracts\/\d+\/file$/];

type RouteContext = { params: Promise<{ path: string[] }> };

export async function GET(request: Request, context: RouteContext) {
  const { path } = await context.params;
  const target = (path ?? []).join("/");
  if (!ALLOWED_PATHS.some((re) => re.test(target))) {
    return NextResponse.json({ detail: "Nieznany plik." }, { status: 404 });
  }

  const token = (await cookies()).get(AUTH_COOKIES.access)?.value;
  if (!token) {
    return NextResponse.json({ detail: "Unauthenticated" }, { status: 401 });
  }

  const host = requestHostFromHeaders(request.headers);
  const upstream = await apiFetchRaw(host, `/api/crm/${target}/`, token);

  if (!upstream.ok) {
    return NextResponse.json(
      { detail: "Plik nie jest dostępny." },
      { status: upstream.status },
    );
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type":
        upstream.headers.get("content-type") ?? "application/octet-stream",
      "Content-Disposition":
        upstream.headers.get("content-disposition") ?? "inline",
      "Cache-Control": "private, no-store",
    },
  });
}
