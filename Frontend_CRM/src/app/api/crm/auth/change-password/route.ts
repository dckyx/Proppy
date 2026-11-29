import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { ApiError, apiPost } from "@/lib/core/api";
import { AUTH_COOKIES } from "@/lib/core/config";
import { requestHostFromHeaders } from "@/lib/auth/session";

/** BFF: zmiana hasła zalogowanego użytkownika (także wymuszona po haśle tymczasowym). */
export async function POST(request: Request) {
  const jar = await cookies();
  const token = jar.get(AUTH_COOKIES.access)?.value;
  if (!token) {
    return NextResponse.json({ detail: "Unauthenticated" }, { status: 401 });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json(
      { detail: "Nieprawidłowe dane." },
      { status: 400 },
    );
  }

  try {
    const user = await apiPost(
      requestHostFromHeaders(request.headers),
      "/api/auth/change-password/",
      json,
      { auth: true, token },
    );
    return NextResponse.json(user);
  } catch (e) {
    if (e instanceof ApiError) {
      return NextResponse.json({ detail: e.message }, { status: e.status });
    }
    return NextResponse.json(
      { detail: "Nie udało się zmienić hasła." },
      { status: 502 },
    );
  }
}
