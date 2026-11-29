/**
 * Typy nieruchomości (oferty).
 * Wspólne dla CRM i publicznej strony WWW.
 */

import type { CurrencyCode, DictionaryItem, GeoJsonPoint } from "./common";
import type { UserPublic } from "./user";

export type PropertyType = "flat" | "house" | "plot";
export type TransactionType = "sale" | "rent" | "lease";
export type PropertyStatus =
  "draft" | "active" | "reserved" | "sold" | "rented" | "archived";

type MarketType = "primary" | "secondary";
type FinishStandard = "to_renovate" | "developer" | "good" | "high" | "luxury";
type OwnershipType = "full_ownership" | "cooperative" | "share" | "other";

export type PropertyLocation = {
  id?: number;
  city: string;
  district?: string | null;
  street?: string | null;
  building_number?: string | null;
  apartment_number?: string | null;
  postal_code?: string | null;
  voivodeship?: string | null;
  coordinates: GeoJsonPoint | null;
  show_exact_location?: boolean;
  show_street?: boolean;
  show_building_number?: boolean;
};

export type PropertyGalleryItem = {
  id: number;
  /** Duży wariant (do 1600 px, WebP). */
  url: string;
  /** Miniatura (480 px). */
  thumb_url?: string | null;
  /** Wszystkie warianty do atrybutu srcset. */
  srcset?: string;
  is_main: boolean;
  order_num: number;
  alt_text: string | null;
};

type DocumentCategory =
  "floor_plan" | "energy_cert" | "land_register" | "mpzp" | "wz" | "other";

export type PropertyDocument = {
  id: number;
  url: string;
  name: string;
  category: DocumentCategory;
  is_public: boolean;
};

export type FlatDetails = {
  rooms: number | null;
  floor: number | null;
  total_floors: number | null;
  market_type: MarketType | null;
  finish: FinishStandard | null;
  build_year: number | null;
  ownership: OwnershipType | null;
  rent_admin: number | null;
  deposit: number | null;
  balcony: boolean | null;
  elevator: boolean | null;
  basement: boolean | null;
  parking: boolean | null;
};

export type HouseDetails = {
  plot_area: number | null;
  roof: string | null;
  building_type: string | null;
  recreational: boolean | null;
  floors: number | null;
  build_year: number | null;
  finish: FinishStandard | null;
  garage: boolean | null;
  basement: boolean | null;
};

export type PlotDetails = {
  plot_type: string | null;
  shape: string | null;
  mpzp: string | null;
  wz: string | null;
  road_access: string | null;
  width: number | null;
  length: number | null;
  utilities: string | null;
};

/** Karta listy z GET /api/public/properties/ */
export type PropertyListItem = {
  id: number;
  property_type: PropertyType | string;
  transaction_type: TransactionType | string;
  status: PropertyStatus | string;
  title: string;
  slug: string;
  area: number;
  price: number;
  currency: CurrencyCode | string;
  price_pln_calculated: number | null;
  location: PropertyLocation | null;
  gallery: PropertyGalleryItem[];
  rooms?: number | null;
  main_image_url?: string | null;
  main_image_srcset?: string;
  /** Krótki opis na mapę / listę (z API). */
  description_short?: string | null;
  heat?: number;
  is_hot?: boolean;
};

/** Szczegóły z GET /api/public/properties/:slug/ */
export type PropertyPublic = PropertyListItem & {
  description: string;
  documents: PropertyDocument[];
  agent: UserPublic | null;
  flat: FlatDetails | null;
  house: HouseDetails | null;
  plot: PlotDetails | null;
  heating?: DictionaryItem[] | string[] | number[];
  security?: DictionaryItem[] | string[] | number[];
  features?: DictionaryItem[] | string[] | number[];
};
