/**
 * Publiczna subskrypcja kalendarza (.ics) dla Apple Calendar / Google / Outlook.
 * Chroniona sekretnym tokenem w adresie (bez logowania: aplikacje kalendarza
 * nie mają naszych ciasteczek). Przekazuje żądanie do Django /api/calendar/<token>/.
 */

import { NextResponse } from "next/server";
import { apiFetchRaw } from "@/lib/core/api";
import { requestHostFromHeaders } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ file: string }> };

export async function GET(request: Request, context: Ctx) {
  const { file } = await context.params;
  const token = file.replace(/\.ics$/i, "");
  if (!/^[A-Za-z0-9_-]{20,128}$/.test(token)) {
    return NextResponse.json({ detail: "Nie znaleziono." }, { status: 404 });
  }
  const host = requestHostFromHeaders(request.headers);
  try {
    // Token w ścieżce jest autoryzacją; nagłówek Authorization nie jest potrzebny.
    const upstream = await apiFetchRaw(host, `/api/calendar/${token}/`, "");
    if (!upstream.ok) {
      return NextResponse.json(
        { detail: "Nie znaleziono." },
        { status: upstream.status === 404 ? 404 : 502 },
      );
    }
    return new NextResponse(await upstream.text(), {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": 'inline; filename="kalendarz.ics"',
        "Cache-Control": "private, max-age=300",
        "X-Robots-Tag": "noindex",
      },
    });
  } catch {
    return NextResponse.json({ detail: "Proxy error" }, { status: 502 });
  }
}
