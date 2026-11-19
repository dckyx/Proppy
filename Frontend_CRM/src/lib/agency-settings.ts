/**
 * Normalizacja ustawień biura z API (motyw, SEO).
 *
 * Uzupełnia brakujące pola wartościami domyślnymi — bezpieczne dla CSS i meta tagów.
 */
import type {
  AgencyPublicProfile,
  AgencySeoMetadata,
  AgencyThemeSettings,
} from "@/types";

/** Domyślna paleta i typografia, gdy theme_settings jest puste lub niepełne. */
export const DEFAULT_THEME = {
  primary_color: "#0c1f1a",
  secondary_color: "#1a3a32",
  accent_color: "#c4a574",
  background_color: "#f7f4ef",
  text_color: "#14201c",
  border_radius: "0.75rem",
  logo_url: null as string | null,
  favicon_url: null as string | null,
  font_heading: null as string | null,
  font_body: null as string | null,
} as const;

export type NormalizedTheme = {
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  background_color: string;
  text_color: string;
  border_radius: string;
  logo_url: string | null;
  favicon_url: string | null;
  font_heading: string | null;
  font_body: string | null;
};

export type NormalizedSeo = {
  title: string;
  description: string;
  og_image_url: string | null;
  keywords: string[];
  robots: string;
};

/** Scala theme_settings z API z DEFAULT_THEME (zmienne CSS zawsze kompletne). */
export function normalizeTheme(
  raw?: AgencyThemeSettings | null,
): NormalizedTheme {
  return {
    primary_color: raw?.primary_color || DEFAULT_THEME.primary_color,
    secondary_color: raw?.secondary_color || DEFAULT_THEME.secondary_color,
    accent_color: raw?.accent_color || DEFAULT_THEME.accent_color,
    background_color: raw?.background_color || DEFAULT_THEME.background_color,
    text_color: raw?.text_color || DEFAULT_THEME.text_color,
    border_radius: raw?.border_radius || DEFAULT_THEME.border_radius,
    logo_url: raw?.logo_url ?? null,
    favicon_url: raw?.favicon_url ?? null,
    font_heading: raw?.font_heading ?? null,
    font_body: raw?.font_body ?? null,
  };
}

/** Scala seo_metadata z API; tytuł/opis z nazwy biura, gdy brak w JSON. */
function normalizeSeo(
  agencyName: string,
  raw?: AgencySeoMetadata | null,
): NormalizedSeo {
  return {
    title: raw?.title?.trim() || agencyName,
    description:
      raw?.description?.trim() || `${agencyName}: oferty nieruchomości.`,
    og_image_url: raw?.og_image_url ?? null,
    keywords: raw?.keywords ?? [],
    robots: raw?.robots?.trim() || "index,follow",
  };
}

/** Profil biura z zawsze uzupełnionym motywem i metadanymi SEO. */
export function normalizeAgencyProfile(
  agency: AgencyPublicProfile,
): AgencyPublicProfile & {
  theme_settings: NormalizedTheme;
  seo_metadata: NormalizedSeo;
} {
  return {
    ...agency,
    email: agency.email ?? "",
    phone: agency.phone ?? "",
    theme_settings: normalizeTheme(agency.theme_settings),
    seo_metadata: normalizeSeo(agency.name, agency.seo_metadata),
  };
}
