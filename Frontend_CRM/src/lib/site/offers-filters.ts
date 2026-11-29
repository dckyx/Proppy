/**
 * Filtry ofert na stronie publicznej — stan klienta bez nawigacji Next,
 * żeby zmiany działały w czasie rzeczywistym (mapa + lista).
 */

import type { PropertyListItem } from "@/types";
import {
  filtersToSearchParams,
  withoutCity,
  withoutMapArea,
  type PropertyFilters,
} from "@/lib/site/property-ui";
import {
  distanceKm,
  getOffersMapArea,
  replaceOffersSearchParams,
  type OffersMapArea,
} from "@/lib/site/offers-map-area";

type Listener = () => void;

/** Publiczna strona — bez filtra statusu w UI (katalog = aktywne oferty). */
const DEFAULT: PropertyFilters = {};

let filters: PropertyFilters = { ...DEFAULT };
let seeded = false;
const listeners = new Set<Listener>();

function notify() {
  listeners.forEach((l) => l());
}

export function getOffersFilters(): PropertyFilters {
  return filters;
}

export function setOffersFilters(next: PropertyFilters): void {
  filters = { ...next };
  seeded = true;
  notify();
}

export function patchOffersFilters(partial: Partial<PropertyFilters>): void {
  filters = { ...filters, ...partial };
  seeded = true;
  notify();
}

export function subscribeOffersFilters(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Seed z URL / SSR — tylko jeśli jeszcze nie ruszano filtrów. */
export function seedOffersFilters(initial: PropertyFilters): void {
  if (seeded) return;
  filters = withoutMapArea({ ...DEFAULT, ...initial });
  seeded = true;
  notify();
}

export function resetOffersFiltersSeed(): void {
  seeded = false;
  filters = { ...DEFAULT };
  notify();
}

function inArea(item: PropertyListItem, area: OffersMapArea): boolean {
  const c = item.location?.coordinates?.coordinates;
  if (!c || c.length < 2) return false;
  return distanceKm(area, { lat: c[1], lng: c[0] }) <= area.radiusKm + 0.01;
}

/** Czy oferta pasuje do filtrów + opcjonalnego obszaru mapy. */
export function propertyMatchesFilters(
  item: PropertyListItem,
  f: PropertyFilters,
  area: OffersMapArea | null,
): boolean {
  if (f.property_type && String(item.property_type) !== f.property_type) {
    return false;
  }
  if (
    f.transaction_type &&
    String(item.transaction_type) !== f.transaction_type
  ) {
    return false;
  }
  if (
    f.price_min &&
    Number(f.price_min) > 0 &&
    item.price < Number(f.price_min)
  ) {
    return false;
  }
  if (
    f.price_max &&
    Number(f.price_max) > 0 &&
    item.price > Number(f.price_max)
  ) {
    return false;
  }
  if (area) {
    return inArea(item, area);
  }
  const cityQ = f.city?.trim().toLowerCase();
  if (cityQ) {
    const city = item.location?.city?.toLowerCase() ?? "";
    if (!city.includes(cityQ)) return false;
  }
  return true;
}

export function filterProperties(
  items: PropertyListItem[],
  f: PropertyFilters,
  area: OffersMapArea | null,
): PropertyListItem[] {
  return items.filter((p) => propertyMatchesFilters(p, f, area));
}

/** Zapisuje filtry + obszar mapy do paska adresu (bez soft-navigation). */
export function syncOffersUrl(nextFilters?: PropertyFilters): void {
  const f = nextFilters ?? filters;
  const area = getOffersMapArea();
  const merged = area
    ? withoutCity({
        ...f,
        lat: area.lat.toFixed(5),
        lng: area.lng.toFixed(5),
        radius_km: String(area.radiusKm),
      })
    : withoutMapArea(f);
  replaceOffersSearchParams(filtersToSearchParams(merged));
}
