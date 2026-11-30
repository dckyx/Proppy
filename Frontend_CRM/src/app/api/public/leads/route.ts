import { NextResponse } from "next/server";
import { ApiError } from "@/lib/core/api";
import { requestHostFromHeaders } from "@/lib/auth/session";
import { leadCreateSchema } from "@/schemas/lead";
import { createLead } from "@/lib/site/tenant";

/** Wysyła lead ze strony do Django /api/public/leads/ */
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

  const parsed = leadCreateSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { detail: parsed.error.issues[0]?.message ?? "Nieprawidłowe dane." },
      { status: 400 },
    );
  }

  try {
    const data = await createLead(host, {
      property: parsed.data.property,
      name: parsed.data.name,
      email: parsed.data.email || "",
      phone: parsed.data.phone || "",
      message: parsed.data.message || "",
      turnstile_token: parsed.data.turnstile_token,
    });
    return NextResponse.json(data, { status: 201 });
  } catch (e) {
    if (e instanceof ApiError) {
      return NextResponse.json({ detail: e.message }, { status: e.status });
    }
    return NextResponse.json(
      { detail: "Nie udało się wysłać zgłoszenia." },
      { status: 502 },
    );
  }
}
