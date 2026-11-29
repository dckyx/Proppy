import { NextResponse } from "next/server";
import { ApiError, apiPost } from "@/lib/core/api";
import { requestHostFromHeaders } from "@/lib/auth/session";

/** BFF: zliczenie wyświetlenia oferty → Django /api/public/properties/<id>/view/ */
export async function POST(request: Request) {
  const host = requestHostFromHeaders(request.headers);
  let json: { property?: unknown; visitor?: unknown };
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ detail: "Nieprawidłowe dane." }, { status: 400 });
  }
  const id = Number(json.property);
  if (!Number.isInteger(id) || id <= 0 || typeof json.visitor !== "string") {
    return NextResponse.json({ detail: "Nieprawidłowe dane." }, { status: 400 });
  }
  try {
    await apiPost(host, `/api/public/properties/${id}/view/`, { visitor: json.visitor }, { auth: false });
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    if (e instanceof ApiError) {
      return NextResponse.json({ detail: e.message }, { status: e.status });
    }
    return NextResponse.json({ detail: "Błąd serwera." }, { status: 502 });
  }
}
