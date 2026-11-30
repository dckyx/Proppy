import { NextResponse } from "next/server";
import { loginSchema } from "@/schemas/auth";
import { setAuthCookies } from "@/lib/auth/cookies";
import { loginWithPassword, requestHostFromHeaders } from "@/lib/auth/session";
import { ApiError } from "@/lib/core/api";

/** Logowanie: ustawia ciasteczka httpOnly z JWT */
export async function POST(request: Request) {
  const host = requestHostFromHeaders(request.headers);

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json(
      { detail: "Nieprawidłowe dane." },
      { status: 400 },
    );
  }

  const parsed = loginSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { detail: parsed.error.issues[0]?.message ?? "Nieprawidłowe dane." },
      { status: 400 },
    );
  }

  try {
    const data = await loginWithPassword(
      host,
      parsed.data.email,
      parsed.data.password,
      parsed.data.turnstile_token,
    );
    const response = NextResponse.json({ user: data.user });
    setAuthCookies(response, {
      access: data.access,
      refresh: data.refresh,
    });
    return response;
  } catch (e) {
    if (e instanceof ApiError) {
      return NextResponse.json(
        { detail: e.message, body: e.body },
        { status: e.status },
      );
    }
    return NextResponse.json(
      { detail: "Nie udało się zalogować. Sprawdź API." },
      { status: 502 },
    );
  }
}
