/** Klient API platformy SaaS */

import { ROOT_DOMAIN } from "@/lib/core/config";

async function parseJson(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function detailOf(data: unknown, fallback: string): string {
  if (
    data &&
    typeof data === "object" &&
    "detail" in data &&
    typeof (data as { detail: unknown }).detail === "string"
  ) {
    return (data as { detail: string }).detail;
  }
  return fallback;
}

export async function checkSlugAvailable(slug: string) {
  const qs = new URLSearchParams({ slug });
  const res = await fetch(`/api/saas/slug-available?${qs}`, {
    cache: "no-store",
  });
  const data = (await parseJson(res)) as {
    available?: boolean;
    detail?: string;
    slug?: string;
  };
  if (!res.ok) {
    throw new Error(detailOf(data, "Nie udało się sprawdzić adresu."));
  }
  return data;
}

export async function sendContact(body: {
  name: string;
  agency_name?: string;
  email: string;
  phone?: string;
  message?: string;
  website?: string;
  turnstile_token?: string;
}) {
  const res = await fetch("/api/saas/contact", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await parseJson(res);
  if (!res.ok) {
    throw new Error(detailOf(data, "Nie udało się wysłać wiadomości."));
  }
}

/** Adres biura: lokalnie http z portem frontendu, a przy własnej domenie https */
function tenantUrl(primaryDomain: string | null, slug: string, path: string) {
  const host = primaryDomain || `${slug}.localhost`;
  if (host === "localhost" || host.endsWith(".localhost")) {
    const port = ROOT_DOMAIN.includes(":") ? ROOT_DOMAIN.split(":")[1] : "";
    return `http://${host}${port ? `:${port}` : ""}${path}`;
  }
  return `https://${host}${path}`;
}

export function tenantCrmLoginUrl(primaryDomain: string | null, slug: string) {
  return tenantUrl(primaryDomain, slug, "/crm/login");
}

/** Sam adres panelu CRM biura (bez kodów i tokenów), do kopiowania */
export function tenantCrmUrl(primaryDomain: string | null, slug: string) {
  return tenantUrl(primaryDomain, slug, "/crm");
}

export function tenantSiteUrl(primaryDomain: string | null, slug: string) {
  return tenantUrl(primaryDomain, slug, "/");
}

/** Strona główna platformy (Proppy CRM): lokalnie http z portem */
export function platformHomeUrl() {
  const host = ROOT_DOMAIN;
  const hostname = host.split(":")[0];
  const local = hostname === "localhost" || hostname.endsWith(".localhost");
  return `${local ? "http" : "https"}://${host}/`;
}
