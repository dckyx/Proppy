/**
 * Rozpoznawanie hosta: SaaS, strona agencji (tenant) lub zarezerwowany slug.
 */

import { ROOT_DOMAIN } from "@/lib/core/config";

export const TENANT_HEADERS = {
  kind: "x-tenant-kind",
  slug: "x-tenant-slug",
  host: "x-tenant-host",
  /** "1" gdy host to domena klienta (spoza domeny platformy). */
  custom: "x-tenant-custom",
  /** Oryginalna ścieżka żądania (ze zapytaniem), do przekierowań kanonicznych. */
  path: "x-site-path",
} as const;

/** Slugi systemowe (PostGIS itd.) — nie są stronami agencji. */
const RESERVED = new Set([
  "tiger",
  "tiger_data",
  "tiger-data",
  "topology",
  "public",
  "postgres",
]);

export function isReservedSlug(slug: string): boolean {
  const n = slug.toLowerCase();
  return (
    RESERVED.has(n) ||
    RESERVED.has(n.replace(/_/g, "-")) ||
    RESERVED.has(n.replace(/-/g, "_")) ||
    n.startsWith("pg-") ||
    n.startsWith("pg_")
  );
}

export type TenantInfo =
  | { kind: "saas"; host: string; slug?: undefined }
  | { kind: "tenant"; host: string; slug: string; custom?: boolean }
  | { kind: "reserved"; host: string; slug: string };

/** Z nagłówka Host: saas | tenant | reserved (używane w middleware). */
export function parseHost(
  hostHeader: string,
  rootDomain = ROOT_DOMAIN,
): TenantInfo {
  const host = hostHeader.toLowerCase();
  const hostname = host.split(":")[0] ?? "";
  const root = rootDomain.toLowerCase().split(":")[0] ?? "";

  if (!hostname || hostname === root || hostname === `www.${root}`) {
    return { kind: "saas", host };
  }

  if (!hostname.endsWith(`.${root}`)) {
    // Adresy techniczne (IP, nazwy kontenerów) to platforma; każda inna domena
    // z kropką to własna domena biura - Django sam sprawdzi, czy jest przypisana.
    const technical = !hostname.includes(".") || /^[\d.]+$/.test(hostname);
    return technical || !/^[a-z0-9.-]+$/.test(hostname)
      ? { kind: "saas", host }
      : { kind: "tenant", host, slug: hostname, custom: true };
  }

  const slug = hostname.slice(0, -(root.length + 1));
  if (!slug || slug.includes(".")) {
    return { kind: "saas", host };
  }

  if (isReservedSlug(slug)) {
    return { kind: "reserved", host, slug };
  }

  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return { kind: "saas", host };
  }

  return { kind: "tenant", host, slug };
}
