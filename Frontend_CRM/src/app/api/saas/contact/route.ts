/** Formularz kontaktowy strony platformy, wysyłany do Django /api/platform/contact/ */

import { CLIENT_IP_HEADER, clientIpFrom } from "@/lib/core/client-ip";
import { NextResponse } from "next/server";
import { API_INTERNAL_URL } from "@/lib/core/config";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { detail: "Nieprawidłowe dane." },
      { status: 400 },
    );
  }
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  // limit zapytań w Django liczy się dla adresu IP klienta, a nie dla kontenera frontendu
  const ip = clientIpFrom(request.headers);
  if (ip) headers[CLIENT_IP_HEADER] = ip;

  try {
    const res = await fetch(`${API_INTERNAL_URL}/api/platform/contact/`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      cache: "no-store",
    });
    const text = await res.text();
    let data: unknown = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = { detail: text };
      }
    }
    return NextResponse.json(data ?? {}, { status: res.status });
  } catch {
    return NextResponse.json(
      { detail: "Usługa chwilowo niedostępna." },
      { status: 502 },
    );
  }
}
