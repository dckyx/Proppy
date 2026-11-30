import { NextResponse } from "next/server";
import { ApiError, apiPost } from "@/lib/core/api";
import { requestHostFromHeaders } from "@/lib/auth/session";

/** Przypomnienie hasła (nowe hasło tymczasowe na prywatny adres użytkownika) */
export async function POST(request: Request) {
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
    const data = await apiPost(
      requestHostFromHeaders(request.headers),
      "/api/auth/forgot-password/",
      json,
      { auth: false },
    );
    return NextResponse.json(data);
  } catch (e) {
    if (e instanceof ApiError) {
      return NextResponse.json(
        { detail: e.message, body: e.body },
        { status: e.status },
      );
    }
    return NextResponse.json(
      { detail: "Nie udało się wysłać wiadomości." },
      { status: 502 },
    );
  }
}
