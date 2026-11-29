/**
 * Po zapisie układu strony — invalidacja cache WWW tenanta.
 */

import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { revalidatePublicListings } from "@/lib/crm/revalidate-public";
import { requestHostFromHeaders } from "@/lib/auth/session";

export async function POST() {
  const h = await headers();
  const host = requestHostFromHeaders(h);
  await revalidatePublicListings(host);
  return NextResponse.json({ ok: true });
}
