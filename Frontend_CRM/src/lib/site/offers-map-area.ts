/**
 * Obszar wyszukiwania z mapy ofert — stan poza Next Routerem,
 * żeby zmiana pinezki nie przeładowywała strony (router.push).
 */

export type OffersMapArea = {
  lat: number;
  lng: number;
  radiusKm: number;
};

type Listener = () => void;

let area: OffersMapArea | null = null;
let mapOpen = false;
const listeners = new Set<Listener>();

function notify() {
  listeners.forEach((l) => l());
}

export function getOffersMapArea(): OffersMapArea | null {
  return area;
}

export function setOffersMapArea(next: OffersMapArea | null): void {
  const same =
    (area === null && next === null) ||
    (area !== null &&
      next !== null &&
      area.lat === next.lat &&
      area.lng === next.lng &&
      area.radiusKm === next.radiusKm);
  if (same) return;
  area = next;
  notify();
}

/** Czy panel mapy jest rozwinięty (ukrywa klasyczne wyszukiwanie). */
export function getOffersMapOpen(): boolean {
  return mapOpen;
}

export function setOffersMapOpen(open: boolean): void {
  if (mapOpen === open) return;
  mapOpen = open;
  notify();
}

export function subscribeOffersMapArea(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Odległość w km (haversine). */
export function distanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Aktualizuje query w pasku adresu bez soft-navigation Next.js. */
export function replaceOffersSearchParams(qs: URLSearchParams): void {
  if (typeof window === "undefined") return;
  const path = qs.toString() ? `/oferty?${qs}` : "/oferty";
  window.history.replaceState(window.history.state, "", path);
}
