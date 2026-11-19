/**
 * API ustawień biura (/api/crm/agency/settings/).
 */

import type {
  AgencyListingSettings,
  AgencySeoMetadata,
  AgencyThemeSettings,
} from "@/types/agency";
import type { SiteLayout } from "@/lib/site-layout";
import { crmFetch } from "@/lib/crm/http";

export type AgencySettings = {
  id: number;
  schema_name: string;
  name: string;
  nip: string;
  email: string;
  phone: string;
  address?: string;
  social_links?: Record<string, string>;
  theme_settings: AgencyThemeSettings;
  seo_metadata: AgencySeoMetadata;
  site_layout: SiteLayout | Record<string, unknown>;
  listing_settings: AgencyListingSettings;
};

export function getAgencySettings() {
  return crmFetch<AgencySettings>("agency/settings");
}

export function updateAgencySettings(
  body: Partial<{
    name: string;
    nip: string;
    email: string;
    phone: string;
    address: string;
    social_links: Record<string, string>;
    theme_settings: AgencyThemeSettings;
    seo_metadata: AgencySeoMetadata;
    site_layout: SiteLayout | Record<string, unknown>;
    listing_settings: AgencyListingSettings;
  }>,
) {
  return crmFetch<AgencySettings>("agency/settings", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export type LogoKind = "logo" | "watermark_image";

/** Wgranie logo (znak biura albo pełne logo) - zwraca zaktualizowany motyw. */
export function uploadAgencyLogo(
  kind: LogoKind,
  file: File | null,
  removeWhite = false,
) {
  const fd = new FormData();
  fd.append("kind", kind);
  if (file) fd.append("file", file);
  // Bez pliku + remove_white: serwer obrabia już wgraną grafikę.
  if (removeWhite) fd.append("remove_white", "1");
  return crmFetch<{ theme_settings: AgencyThemeSettings }>("agency/branding", {
    method: "POST",
    body: fd,
  });
}

export function deleteAgencyLogo(kind: LogoKind) {
  return crmFetch<{ theme_settings: AgencyThemeSettings }>("agency/branding", {
    method: "DELETE",
    searchParams: { kind },
  });
}

/** Nakłada aktualny znak wodny na wszystkie istniejące zdjęcia ofert (w tle). */
export function rewatermarkPhotos() {
  return crmFetch<{ queued: boolean; photos?: number }>("agency/rewatermark", {
    method: "POST",
  });
}
