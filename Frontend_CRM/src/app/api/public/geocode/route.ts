/**
 * Endpoint geokodowania dla frontu — wywołuje Nominatim po stronie serwera.
 */

import { NextResponse } from "next/server";
import { geocodeCity, reverseGeocode, suggestAddresses } from "@/lib/site/geocode";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim().slice(0, 200);
  const lat = searchParams.get("lat");
  const lng = searchParams.get("lng");
  const suggest = searchParams.get("suggest") === "1";
  const limit = Math.min(
    10,
    Math.max(1, Number(searchParams.get("limit")) || 6),
  );

  try {
    if (q && suggest) {
      const results = await suggestAddresses(q, limit);
      return NextResponse.json(
        { results },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    if (q) {
      const result = await geocodeCity(q);
      if (!result) {
        return NextResponse.json(
          { detail: "Nie znaleziono lokalizacji." },
          { status: 404 },
        );
      }
      return NextResponse.json(result);
    }

    if (lat && lng) {
      const result = await reverseGeocode(Number(lat), Number(lng));
      if (!result) {
        return NextResponse.json(
          { detail: "Nie znaleziono lokalizacji." },
          { status: 404 },
        );
      }
      return NextResponse.json(result);
    }

    return NextResponse.json(
      { detail: "Podaj q=adres, q+suggest=1, albo lat+lng." },
      { status: 400 },
    );
  } catch {
    return NextResponse.json(
      { detail: "Geokodowanie niedostępne." },
      { status: 502 },
    );
  }
}
