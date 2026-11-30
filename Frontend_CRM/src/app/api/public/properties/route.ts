import { NextResponse } from "next/server";
import { ApiError, apiGet } from "@/lib/core/api";
import { requestHostFromHeaders } from "@/lib/auth/session";
import type { Paginated, PropertyListItem } from "@/types";

/** Zwraca oferty po identyfikatorach (ulubione i ostatnio oglądane), tylko publiczne */
export async function GET(request: Request) {
  const host = requestHostFromHeaders(request.headers);
  const ids = (new URL(request.url).searchParams.get("ids") ?? "")
    .split(",")
    .filter((x) => /^\d+$/.test(x))
    .slice(0, 50)
    .join(",");
  if (!ids) return NextResponse.json({ results: [] });
  try {
    const page = await apiGet<Paginated<PropertyListItem>>(
      host,
      "/api/public/properties/",
      { auth: false, revalidate: false, searchParams: { ids, status: "all" } },
    );
    return NextResponse.json(
      { results: page.results },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    if (e instanceof ApiError) {
      return NextResponse.json({ detail: e.message }, { status: e.status });
    }
    return NextResponse.json({ detail: "Błąd serwera." }, { status: 502 });
  }
}
