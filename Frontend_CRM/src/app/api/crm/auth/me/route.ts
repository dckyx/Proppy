import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";

/** Zwraca bieżącego użytkownika CRM (ciasteczko, potem Django /me/) */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ detail: "Unauthenticated" }, { status: 401 });
  }
  return NextResponse.json(user);
}
