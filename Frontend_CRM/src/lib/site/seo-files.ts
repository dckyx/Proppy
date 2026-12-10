/** robots.txt i sitemap.xml biura: treść generuje Django, tu tylko pobieramy ją dla hosta z żądania */

import { headers } from "next/headers";
import { apiFetchRaw } from "@/lib/core/api";
import { TENANT_HEADERS } from "@/lib/core/host";

const CACHE = "public, max-age=300, s-maxage=300";

/** Strona marketingowa platformy: indeksowana, ale bez panelu i API */
const SAAS_ROBOTS =
  "User-agent: *\nAllow: /\nDisallow: /crm\nDisallow: /panel\nDisallow: /app\nDisallow: /api\n";
/** Gdy API biura nie odpowiada (np. biuro zawieszone), nie pozwalamy na indeksowanie */
const BLOCK_ALL = "User-agent: *\nDisallow: /\n";

async function tenantHost(): Promise<string | null> {
  const h = await headers();
  if (h.get(TENANT_HEADERS.kind) !== "tenant") return null;
  return h.get(TENANT_HEADERS.host);
}

async function fetchText(host: string, path: string): Promise<string | null> {
  try {
    const res = await apiFetchRaw(host, path, "");
    return res.ok ? await res.text() : null;
  } catch {
    return null;
  }
}

export async function robotsResponse(): Promise<Response> {
  const host = await tenantHost();
  const body = host
    ? ((await fetchText(host, "/api/public/robots.txt")) ?? BLOCK_ALL)
    : SAAS_ROBOTS;
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": CACHE,
    },
  });
}

export async function sitemapResponse(): Promise<Response> {
  const host = await tenantHost();
  const body = host ? await fetchText(host, "/api/public/sitemap.xml") : null;
  if (!body) return new Response("Not found", { status: 404 });
  return new Response(body, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": CACHE,
    },
  });
}
