/**
 * Dane tenanta z nagłówków proxy: agencja, oferty publiczne, leady.
 */

import { headers } from "next/headers";
import { ApiError, apiGet, apiPost } from "@/lib/core/api";
import {
  normalizeAgencyProfile,
  type NormalizedSeo,
  type NormalizedTheme,
} from "@/lib/site/agency-settings";
import { isReservedSlug, TENANT_HEADERS, type TenantInfo } from "@/lib/core/host";
import type { PropertyFilters } from "@/lib/site/property-ui";
import type {
  AgencyPublicProfile,
  Paginated,
  PropertyListItem,
  PropertyPublic,
} from "@/types";

/** Tenant z nagłówków ustawionych w proxy (komponenty serwerowe). */
async function getRequestTenant(): Promise<TenantInfo> {
  const h = await headers();
  const kind = h.get(TENANT_HEADERS.kind);
  const host = h.get(TENANT_HEADERS.host) ?? "localhost:3000";
  const slug = h.get(TENANT_HEADERS.slug);

  if (kind === "tenant" && slug) {
    return { kind: "tenant", host, slug };
  }
  return { kind: "saas", host };
}

type TenantBootstrap = {
  slug: string;
  host: string;
  agency: AgencyPublicProfile & {
    theme_settings: NormalizedTheme;
    seo_metadata: NormalizedSeo;
  };
  theme: NormalizedTheme;
  seo: NormalizedSeo;
};

type TenantAgency = {
  slug: string;
  host: string;
  agency: TenantBootstrap["agency"];
};

export async function getTenantBootstrap(): Promise<TenantBootstrap | null> {
  const tenant = await getRequestTenant();
  if (tenant.kind !== "tenant" || isReservedSlug(tenant.slug)) return null;

  try {
    const raw = await apiGet<AgencyPublicProfile>(
      tenant.host,
      "/api/public/agency/",
      {
        auth: false,
        revalidate: 60,
        tags: [`agency:${tenant.slug}`, `bootstrap:${tenant.slug}`],
      },
    );

    const agency = normalizeAgencyProfile(raw);
    return {
      slug: tenant.slug,
      host: tenant.host,
      agency,
      theme: agency.theme_settings,
      seo: agency.seo_metadata,
    };
  } catch (e) {
    if (e instanceof ApiError || e instanceof TypeError) return null;
    throw e;
  }
}

export async function getAgency(): Promise<TenantAgency | null> {
  const bootstrap = await getTenantBootstrap();
  if (!bootstrap) return null;
  return {
    slug: bootstrap.slug,
    host: bootstrap.host,
    agency: bootstrap.agency,
  };
}

export type TeamMember = {
  id: number;
  first_name: string;
  last_name: string;
  role: string;
  position: string;
  photo_url: string | null;
  email: string;
  phone: string;
};

/** Zespół biura (publiczna strona „Nasz zespół”). */
export async function getTeam(): Promise<TeamMember[]> {
  const tenant = await getRequestTenant();
  if (tenant.kind !== "tenant" || isReservedSlug(tenant.slug)) return [];
  try {
    return await apiGet<TeamMember[]>(tenant.host, "/api/public/team/", {
      auth: false,
      revalidate: false,
    });
  } catch {
    return [];
  }
}

/** Lista ofert publicznych z filtrami (typ, cena, miasto, promień na mapie). */
export async function getProperties(
  filters: PropertyFilters = {},
): Promise<PropertyListItem[]> {
  const tenant = await getRequestTenant();
  if (tenant.kind !== "tenant" || isReservedSlug(tenant.slug)) return [];

  try {
    const useGeo = Boolean(filters.lat && filters.lng);
    const page = await apiGet<Paginated<PropertyListItem>>(
      tenant.host,
      "/api/public/properties/",
      {
        auth: false,
        // Bez cache — zmiany z CRM mają od razu widać na stronie WWW.
        revalidate: false,
        tags: [`properties:${tenant.slug}`],
        searchParams: {
          property_type: filters.property_type || undefined,
          transaction_type: filters.transaction_type || undefined,
          // Albo filtr miasta, albo promień mapy — nie oba naraz.
          city: useGeo ? undefined : filters.city || undefined,
          price_min: filters.price_min || undefined,
          price_max: filters.price_max || undefined,
          status: filters.status || "active",
          lat: useGeo ? filters.lat : undefined,
          lng: useGeo ? filters.lng : undefined,
          radius_km: useGeo ? filters.radius_km || undefined : undefined,
        },
      },
    );
    return page.results;
  } catch {
    return [];
  }
}

export async function getProperty(
  slug: string,
): Promise<PropertyPublic | null> {
  const tenant = await getRequestTenant();
  if (tenant.kind !== "tenant" || isReservedSlug(tenant.slug)) return null;

  try {
    return await apiGet<PropertyPublic>(
      tenant.host,
      `/api/public/properties/${encodeURIComponent(slug)}/`,
      {
        auth: false,
        revalidate: false,
        tags: [`property:${tenant.slug}:${slug}`, `properties:${tenant.slug}`],
      },
    );
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

type LeadPayload = {
  property: number;
  name: string;
  email?: string;
  phone?: string;
  message?: string;
  turnstile_token?: string;
};

export async function createLead(
  host: string,
  payload: LeadPayload,
): Promise<{ id: number; status: string }> {
  return apiPost(host, "/api/public/leads/", payload, { auth: false });
}
