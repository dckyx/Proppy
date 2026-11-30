/** Sprawdza, czy nazwa biura jest wolna (Django /api/platform/slug-available/) */

import { NextResponse } from "next/server";
import { API_INTERNAL_URL } from "@/lib/core/config";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const slug = searchParams.get("slug") || "";
  try {
    const res = await fetch(
      `${API_INTERNAL_URL}/api/platform/slug-available/?slug=${encodeURIComponent(slug)}`,
      { cache: "no-store", headers: { Accept: "application/json" } },
    );
    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json(
      { available: false, detail: "Backend niedostępny." },
      { status: 502 },
    );
  }
}
