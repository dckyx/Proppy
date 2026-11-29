import type { SoftDelete, Timestamps } from "./common";

export type AgencyThemeSettings = {
  primary_color?: string;
  secondary_color?: string;
  accent_color?: string;
  background_color?: string;
  text_color?: string;
  /** Jedno logo biura: nagłówek strony (lewy górny róg), favicon, PDF. */
  logo_url?: string | null;
  /** Dodatkowa grafika wyłącznie do znaku wodnego (tylko w CRM). */
  watermark_image_url?: string | null;
  favicon_url?: string | null;
  font_heading?: string | null;
  font_body?: string | null;
  border_radius?: string | null;
};

export type AgencySeoMetadata = {
  title?: string;
  description?: string;
  og_image_url?: string | null;
  keywords?: string[];
  robots?: string;
};

type AgencyDomain = {
  id: number;
  domain: string;
  is_primary: boolean;
};

/** Biuro (tenant) — branding ze schematu publicznego. */
export type Agency = SoftDelete &
  Timestamps & {
    id: number;
    schema_name: string;
    name: string;
    nip: string;
    email: string;
    phone: string;
    theme_settings: AgencyThemeSettings;
    seo_metadata: AgencySeoMetadata;
    /** Układ stron WWW (moduły home / about / contact / privacy). */
    site_layout?:
      | {
          pages?: Record<string, unknown[]>;
          homepage?: unknown[];
        }
      | Record<string, unknown>
      | null;
    domains?: AgencyDomain[];
  };

/** Co odwiedzający widzi przy ofertach (ustawia administrator). */
export type AgencyListingFlags = {
  show_price: boolean;
  show_price_per_m2: boolean;
  show_map: boolean;
  show_agent: boolean;
  show_agent_phone: boolean;
  show_agent_email: boolean;
  show_documents: boolean;
  show_hot_badge: boolean;
  show_status_badge: boolean;
  show_details: boolean;
  show_features: boolean;
  address_level: "offer" | "street" | "district" | "city";
  public_statuses: string[];
  default_sort: "newest" | "price_asc" | "price_desc" | "area_desc";
};

export type WatermarkSettings = {
  enabled: boolean;
  kind: "text" | "logo" | "image";
  text: string;
  position:
    | "top_left"
    | "top_right"
    | "bottom_left"
    | "bottom_right"
    | "center"
    | "tiled";
  opacity: number;
  size: number;
  apply_to_main_only: boolean;
};

export type AgencyListingSettings = AgencyListingFlags & {
  watermark: WatermarkSettings;
};

export type AgencyPublicProfile = Pick<
  Agency,
  | "id"
  | "name"
  | "email"
  | "phone"
  | "theme_settings"
  | "seo_metadata"
  | "site_layout"
> & {
  /** Flagi widoczności ofert (z publicznego API biura). */
  listing?: AgencyListingFlags;
  /** Biuro demonstracyjne (dane testowe): pokazujemy baner. */
  is_demo?: boolean;
  /** Domena klienta, pod którą strona publiczna jest kanoniczna (albo null). */
  canonical_host?: string | null;
  /** Wszystkie domeny klienta tego biura. */
  custom_domains?: string[];
  /** Dane do stopki strony biura. */
  nip?: string;
  address?: string;
  social_links?: Record<string, string>;
};
