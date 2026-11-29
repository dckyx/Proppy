/**
 * Proxy BFF do Django /api/crm/* — token JWT z ciasteczek, bez wystawiania go w przeglądarce.
 */

import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { ApiError, apiFetchRaw, apiRequest } from "@/lib/core/api";
import { AUTH_COOKIES } from "@/lib/core/config";
import { requestHostFromHeaders } from "@/lib/auth/session";
import { revalidatePublicListings } from "@/lib/crm/revalidate-public";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

type RouteContext = { params: Promise<{ path: string[] }> };

async function maybeRevalidatePublic(
  host: string,
  segments: string[],
  method: string,
  data: unknown,
) {
  if (method === "GET") return;
  if (segments[0] !== "properties") return;

  const record =
    data && typeof data === "object" ? (data as Record<string, unknown>) : null;
  const slug = typeof record?.slug === "string" ? record.slug : null;
  const id =
    typeof record?.id === "number" || typeof record?.id === "string"
      ? record.id
      : segments[1] && /^\d+$/.test(segments[1])
        ? segments[1]
        : null;

  await revalidatePublicListings(host, { slug, id });
}

/** Segment ścieżki nie może wychodzić poza /api/crm/ (np. "..", "%2e%2e", ukośniki). */
function isSafeSegment(segment: string): boolean {
  return (
    segment !== "" &&
    segment !== "." &&
    segment !== ".." &&
    !/[\\/\u0000]/.test(segment)
  );
}

/** Żądania zmieniające dane muszą pochodzić z tej samej witryny (ochrona CSRF). */
function isSameOrigin(request: Request, host: string): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // narzędzia bez przeglądarki; ciasteczko jest i tak SameSite=Lax
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

async function proxy(request: Request, context: RouteContext) {
  const { path } = await context.params;
  const segments = path ?? [];
  if (!segments.every(isSafeSegment)) {
    return NextResponse.json(
      { detail: "Nieprawidłowa ścieżka." },
      { status: 400 },
    );
  }
  const djangoPath = `/api/crm/${segments.join("/")}/`;

  const jar = await cookies();
  const token = jar.get(AUTH_COOKIES.access)?.value;
  if (!token) {
    return NextResponse.json({ detail: "Unauthenticated" }, { status: 401 });
  }

  const host = requestHostFromHeaders(request.headers);
  if (request.method !== "GET" && !isSameOrigin(request, host)) {
    return NextResponse.json(
      { detail: "Niedozwolone źródło żądania." },
      { status: 403 },
    );
  }
  const method = request.method.toUpperCase() as
    "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

  const url = new URL(request.url);
  const searchParams: Record<string, string> = {};
  url.searchParams.forEach((value, key) => {
    searchParams[key] = value;
  });

  const contentType = request.headers.get("content-type") || "";
  let body: unknown;
  if (method !== "GET" && method !== "DELETE") {
    if (contentType.includes("multipart/form-data")) {
      body = await request.formData();
    } else if (contentType.includes("application/json")) {
      try {
        body = await request.json();
      } catch {
        body = undefined;
      }
    } else if (contentType) {
      body = await request.text();
    }
  }

  // Plik kalendarza (.ics) przekazujemy bez parsowania JSON.
  if (
    method === "GET" &&
    segments.length === 3 &&
    segments[0] === "appointments" &&
    segments[2] === "ics" &&
    /^\d+$/.test(segments[1])
  ) {
    try {
      const upstream = await apiFetchRaw(host, djangoPath, token);
      if (!upstream.ok) {
        return NextResponse.json(
          { detail: "Nie udało się pobrać pliku kalendarza." },
          { status: upstream.status },
        );
      }
      return new NextResponse(await upstream.text(), {
        headers: {
          "Content-Type": "text/calendar; charset=utf-8",
          "Content-Disposition": `attachment; filename="spotkanie-${segments[1]}.ics"`,
          "Cache-Control": "no-store",
        },
      });
    } catch {
      return NextResponse.json({ detail: "Proxy error" }, { status: 502 });
    }
  }

  // Cały kalendarz jako plik .ics (opcjonalnie ?agent=<id>|all).
  if (
    method === "GET" &&
    segments.length === 2 &&
    segments[0] === "calendar" &&
    segments[1] === "export"
  ) {
    try {
      const qs = new URLSearchParams(searchParams).toString();
      const upstream = await apiFetchRaw(
        host,
        `${djangoPath}${qs ? `?${qs}` : ""}`,
        token,
      );
      if (!upstream.ok) {
        return NextResponse.json(
          { detail: "Nie udało się pobrać kalendarza." },
          { status: upstream.status },
        );
      }
      return new NextResponse(await upstream.text(), {
        headers: {
          "Content-Type": "text/calendar; charset=utf-8",
          "Content-Disposition": 'attachment; filename="kalendarz.ics"',
          "Cache-Control": "no-store",
        },
      });
    } catch {
      return NextResponse.json({ detail: "Proxy error" }, { status: 502 });
    }
  }

  try {
    const data = await apiRequest<unknown>(host, djangoPath, {
      method,
      body,
      token,
      auth: true,
      searchParams,
      revalidate: false,
    });

    await maybeRevalidatePublic(host, segments, method, data);

    if (data === undefined) {
      return new NextResponse(null, {
        status: 204,
        headers: { "Cache-Control": "no-store" },
      });
    }
    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    if (e instanceof ApiError) {
      return NextResponse.json(
        typeof e.body === "object" && e.body !== null
          ? e.body
          : { detail: e.message },
        { status: e.status, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json({ detail: "Proxy error" }, { status: 502 });
  }
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
