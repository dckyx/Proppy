/**
 * Pomocnicze funkcje UI ofert na stronie publicznej tenanta.
 *
 * Formatowanie cen/etykiet, główne zdjęcie oraz synchronizacja filtrów z URL
 * (w tym wyszukiwanie obszarem na mapie vs. filtr miasta).
 */
import { translate, type Locale, DEFAULT_LOCALE, LOCALE_TAG } from "@/lib/i18n";
import type { PropertyListItem, PropertyType, TransactionType } from "@/types";

export function formatPrice(
  price: number | null | undefined,
  currency: string = "PLN",
  locale: Locale = DEFAULT_LOCALE,
): string {
  // Biuro może ukryć cenę na stronie (API zwraca wtedy null).
  if (price == null) {
    return locale === "pl" ? "Cena na zapytanie" : "Price on request";
  }
  try {
    return new Intl.NumberFormat(LOCALE_TAG[locale], {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(price);
  } catch {
    return `${price} ${currency}`;
  }
}

export function propertyTypeLabel(
  type: string,
  locale: Locale = DEFAULT_LOCALE,
): string {
  if (type === "flat" || type === "house" || type === "plot") {
    return translate(locale, `property.type.${type}`);
  }
  return type;
}

export function transactionLabel(
  type: string,
  locale: Locale = DEFAULT_LOCALE,
): string {
  if (type === "rent" || type === "sale" || type === "lease") {
    return translate(locale, `property.transaction.${type}`);
  }
  return type;
}

export function mainImage(item: PropertyListItem): string | null {
  return (
    item.main_image_url ??
    item.gallery.find((g) => g.is_main)?.url ??
    item.gallery[0]?.url ??
    null
  );
}

export type PropertyFilters = {
  property_type?: PropertyType | "";
  transaction_type?: TransactionType | "";
  city?: string;
  price_min?: string;
  price_max?: string;
  status?: "active" | "reserved" | "all" | "";
  lat?: string;
  lng?: string;
  radius_km?: string;
};

/** Czy aktywne jest wyszukiwanie promieniem (współrzędne z mapy). */
export function hasMapArea(filters: PropertyFilters): boolean {
  return Boolean(filters.lat && filters.lng);
}

/** Usuwa parametry obszaru mapy — powrót do wyszukiwania po mieście/tekście. */
export function withoutMapArea(filters: PropertyFilters): PropertyFilters {
  const next = { ...filters };
  delete next.lat;
  delete next.lng;
  delete next.radius_km;
  return next;
}

/** Usuwa filtr miasta — lokalizację określa wyłącznie obszar z mapy. */
export function withoutCity(filters: PropertyFilters): PropertyFilters {
  const next = { ...filters };
  delete next.city;
  return next;
}

export function filtersFromSearchParams(
  params: URLSearchParams,
): PropertyFilters {
  return {
    property_type: (params.get("property_type") as PropertyType) || "",
    transaction_type: (params.get("transaction_type") as TransactionType) || "",
    city: params.get("city") || "",
    price_min: params.get("price_min") || "",
    price_max: params.get("price_max") || "",
    status: (params.get("status") as PropertyFilters["status"]) || "",
    lat: params.get("lat") || "",
    lng: params.get("lng") || "",
    radius_km: params.get("radius_km") || "",
  };
}

export function filtersToSearchParams(
  filters: PropertyFilters,
): URLSearchParams {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null || value === "") continue;
    // Status nie jest w publicznym UI — nie zaśmiecaj URL.
    if (key === "status") continue;
    qs.set(key, String(value));
  }
  return qs;
}
