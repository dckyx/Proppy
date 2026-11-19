/**
 * Wybór lokalizacji ofert na mapie (Leaflet) na stronie publicznej.
 *
 * Aktywny obszar (lat/lng + promień) zastępuje filtr tekstowy miasta.
 * Oferty poza okręgiem są półprzezroczyste; klik pinezki otwiera dymek z podglądem.
 */
"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import { Collapse } from "@/components/ui/Collapse";
import { useSearchParams } from "next/navigation";
import type { PropertyListItem, PropertyType } from "@/types";
import {
  filtersFromSearchParams,
  formatPrice,
  mainImage,
  propertyTypeLabel,
  transactionLabel,
} from "@/lib/property-ui";
import {
  distanceKm,
  getOffersMapArea,
  getOffersMapOpen,
  setOffersMapArea,
  setOffersMapOpen,
  subscribeOffersMapArea,
  type OffersMapArea,
} from "@/lib/offers-map-area";
import {
  getOffersFilters,
  patchOffersFilters,
  propertyMatchesFilters,
  seedOffersFilters,
  subscribeOffersFilters,
  syncOffersUrl,
} from "@/lib/offers-filters";
import { PropertyFiltersForm } from "@/components/site/PropertyFiltersForm";
import { useLocale } from "@/lib/i18n";

type MapPoint = {
  id: number;
  lat: number;
  lng: number;
  slug: string;
  title: string;
  type: string;
  transaction: string;
  price: number;
  currency: string;
  area: number | null;
  rooms: number | null;
  city: string | null;
  image: string | null;
  description: string;
  inRadius: boolean;
};

const PIN_COLORS: Record<PropertyType | "default", string> = {
  flat: "#1d4ed8",
  house: "#0c1f1a",
  plot: "#b45309",
  default: "#64748b",
};

const DEFAULT_RADIUS_KM = 5;
const MIN_RADIUS_KM = 1;
const MAX_RADIUS_KM = 50;
const POLAND_CENTER: [number, number] = [52.069, 19.48];
const AREA_FILL = 0.15;
const EASE = [0.16, 1, 0.3, 1] as const;

function pinColor(type: string): string {
  if (type === "flat" || type === "house" || type === "plot") {
    return PIN_COLORS[type];
  }
  return PIN_COLORS.default;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function propertyIcon(
  L: typeof import("leaflet"),
  type: string,
  inRadius: boolean,
) {
  const color = pinColor(type);
  const opacity = inRadius ? 1 : 0.28;
  const size = inRadius ? 14 : 11;
  return L.divIcon({
    className: "",
    html: `<span style="display:block;width:${size}px;height:${size}px;border-radius:999px;background:${color};opacity:${opacity};border:${inRadius ? "2.5px" : "1.5px"} solid ${inRadius ? "#fff" : "rgba(255,255,255,.55)"};box-shadow:${inRadius ? "0 1px 4px rgba(0,0,0,.4)" : "none"}"></span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function centerIcon(L: typeof import("leaflet")) {
  return L.divIcon({
    className: "",
    html: `<span style="display:block;width:18px;height:18px;border-radius:999px;background:#c4a574;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.45)"></span>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
}

/** Dymek HTML przypięty do pinezki oferty. */
function popupHtml(point: MapPoint): string {
  const highlights = [
    point.area ? `${point.area} m²` : null,
    point.rooms ? `${point.rooms} pok.` : null,
    point.city,
    propertyTypeLabel(point.type),
    transactionLabel(point.transaction),
  ].filter(Boolean) as string[];

  const image = point.image
    ? `<img class="agency-map-popup__img" src="${escapeHtml(point.image)}" alt="" />`
    : `<div class="agency-map-popup__img agency-map-popup__img--empty">Brak zdjęcia</div>`;

  const badge = !point.inRadius
    ? `<span class="agency-map-popup__badge">Poza obszarem</span>`
    : "";

  const description = point.description
    ? `<p class="agency-map-popup__desc">${escapeHtml(point.description)}</p>`
    : "";

  const facts = highlights.length
    ? `<p class="agency-map-popup__facts">${escapeHtml(highlights.join(" · "))}</p>`
    : "";

  return `
    <article class="agency-map-popup">
      <div class="agency-map-popup__media">
        ${image}
        ${badge}
      </div>
      <div class="agency-map-popup__body">
        <h3 class="agency-map-popup__title">${escapeHtml(point.title)}</h3>
        ${description}
        ${facts}
        <div class="agency-map-popup__row">
          <p class="agency-map-popup__price">${escapeHtml(formatPrice(point.price, point.currency))}</p>
          <a class="agency-map-popup__link" href="/oferty/${escapeHtml(point.slug)}">Zobacz ofertę</a>
        </div>
      </div>
    </article>
  `;
}

const POPUP_STYLES = `
.agency-map-popup-pane .leaflet-popup-content-wrapper {
  padding: 0;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 12px 32px rgba(12, 31, 26, 0.22);
  border: 1px solid rgba(12, 31, 26, 0.12);
}
.agency-map-popup-pane .leaflet-popup-content {
  margin: 0;
  width: 260px !important;
  line-height: 1.35;
}
.agency-map-popup-pane .leaflet-popup-tip {
  background: #fff;
  box-shadow: none;
}
.agency-map-popup-pane .leaflet-popup-close-button {
  top: 6px !important;
  right: 8px !important;
  width: 26px !important;
  height: 26px !important;
  border-radius: 999px;
  background: rgba(255,255,255,.92) !important;
  color: #0c1f1a !important;
  font-size: 16px !important;
  line-height: 24px !important;
  font-weight: 500;
  box-shadow: 0 1px 4px rgba(0,0,0,.18);
}
.agency-map-popup {
  font-family: inherit;
  color: #0c1f1a;
  background: #fff;
}
.agency-map-popup__media {
  position: relative;
}
.agency-map-popup__img {
  display: block;
  width: 100%;
  height: 128px;
  object-fit: cover;
  background: #e8e4dc;
}
.agency-map-popup__img--empty {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  color: rgba(255,255,255,.75);
  background: linear-gradient(135deg, #0c1f1a, #1d4ed8);
}
.agency-map-popup__badge {
  position: absolute;
  left: 8px;
  top: 8px;
  border-radius: 6px;
  background: rgba(255,255,255,.92);
  padding: 2px 7px;
  font-size: 10px;
  font-weight: 500;
  color: rgba(12,31,26,.55);
}
.agency-map-popup__body {
  padding: 10px 12px 12px;
}
.agency-map-popup__title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.3;
  color: #0c1f1a;
}
.agency-map-popup__desc {
  margin: 6px 0 0;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-size: 11px;
  line-height: 1.45;
  color: rgba(12,31,26,.55);
}
.agency-map-popup__facts {
  margin: 6px 0 0;
  font-size: 11px;
  color: rgba(12,31,26,.5);
}
.agency-map-popup__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 10px;
}
.agency-map-popup__price {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: #a8834a;
}
.agency-map-popup__link {
  display: inline-flex;
  align-items: center;
  border-radius: 8px;
  background: #0c1f1a;
  padding: 6px 10px;
  font-size: 11px;
  font-weight: 500;
  color: #fff !important;
  text-decoration: none !important;
}
.agency-map-popup__link:hover {
  opacity: 0.9;
}
`;

function ensurePopupStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById("agency-map-popup-styles")) return;
  const style = document.createElement("style");
  style.id = "agency-map-popup-styles";
  style.textContent = POPUP_STYLES;
  document.head.appendChild(style);
}

async function cityLabelFor(lat: number, lng: number): Promise<string> {
  try {
    const qs = new URLSearchParams({ lat: String(lat), lng: String(lng) });
    const res = await fetch(`/api/public/geocode?${qs}`);
    if (!res.ok) return "";
    const geo = (await res.json()) as { city?: string };
    return geo.city ?? "";
  } catch {
    return "";
  }
}

function MapPinIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 21s7-4.5 7-11a7 7 0 10-14 0c0 6.5 7 11 7 11z"
      />
      <circle cx="12" cy="10" r="2.25" />
    </svg>
  );
}

type MapCanvasProps = {
  points: MapPoint[];
  center: { lat: number; lng: number } | null;
  radiusKm: number;
  fitToken: string;
  onPick: (lat: number, lng: number) => void;
};

function MapCanvas({
  points,
  center,
  radiusKm,
  fitToken,
  onPick,
}: MapCanvasProps) {
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const circleRef = useRef<import("leaflet").Circle | null>(null);
  const markerRef = useRef<import("leaflet").Marker | null>(null);
  const pinsRef = useRef<import("leaflet").LayerGroup | null>(null);

  const initial = useRef({ points, center, radiusKm });
  const onPickRef = useRef(onPick);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    onPickRef.current = onPick;
  }, [onPick]);

  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | null = null;

    async function init() {
      const L = (await import("leaflet")).default;
      await import("leaflet/dist/leaflet.css");
      ensurePopupStyles();

      const el = elRef.current;
      if (cancelled || !el || mapRef.current) return;

      leafletRef.current = L;
      const start = initial.current;
      const at = start.center;
      const position: [number, number] = at ? [at.lat, at.lng] : POLAND_CENTER;

      const map = L.map(el, { center: position, zoom: at ? 11 : 6 });
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap",
        maxZoom: 19,
      }).addTo(map);

      // Osobna warstwa dymków nad pinezkami i kontrolkami mapy
      map.createPane("agencyPopup");
      const popupPane = map.getPane("agencyPopup");
      if (popupPane) {
        popupPane.classList.add("agency-map-popup-pane");
        popupPane.style.zIndex = "650";
      }

      pinsRef.current = L.layerGroup().addTo(map);

      circleRef.current = L.circle(position, {
        radius: start.radiusKm * 1000,
        color: "#a8834a",
        fillColor: "#c4a574",
        fillOpacity: at ? AREA_FILL : 0,
        opacity: at ? 1 : 0,
        weight: 2,
        dashArray: "6 5",
      }).addTo(map);

      const marker = L.marker(position, {
        icon: centerIcon(L),
        draggable: true,
        keyboard: false,
        zIndexOffset: 500,
      });
      marker.on("drag", (e) => {
        const p = (e.target as import("leaflet").Marker).getLatLng();
        circleRef.current?.setLatLng(p);
      });
      marker.on("dragend", (e) => {
        const p = (e.target as import("leaflet").Marker).getLatLng();
        onPickRef.current(p.lat, p.lng);
      });
      markerRef.current = marker;
      if (at) marker.addTo(map);

      map.on("click", (e) => onPickRef.current(e.latlng.lat, e.latlng.lng));

      if (!at && start.points.length > 0) {
        const bounds = L.latLngBounds(
          start.points.map((p) => [p.lat, p.lng] as [number, number]),
        );
        map.fitBounds(bounds.pad(0.3), { animate: false, maxZoom: 12 });
      }

      observer = new ResizeObserver(() =>
        map.invalidateSize({ animate: false }),
      );
      observer.observe(el);

      mapRef.current = map;
      map.invalidateSize({ animate: false });
      if (!cancelled) setReady(true);
    }

    void init();

    return () => {
      cancelled = true;
      observer?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
      circleRef.current = null;
      markerRef.current = null;
      pinsRef.current = null;
    };
  }, []);

  // Pinezki z dymkiem podglądu przypiętym do kropki
  useEffect(() => {
    const L = leafletRef.current;
    const layer = pinsRef.current;
    if (!ready || !L || !layer) return;

    layer.clearLayers();
    const ordered = [...points].sort(
      (a, b) => Number(a.inRadius) - Number(b.inRadius),
    );
    for (const p of ordered) {
      const m = L.marker([p.lat, p.lng], {
        icon: propertyIcon(L, p.type, p.inRadius),
        opacity: 1,
        zIndexOffset: p.inRadius ? 200 : 50,
      });
      m.bindPopup(popupHtml(p), {
        maxWidth: 280,
        minWidth: 240,
        offset: [0, -6],
        autoPan: true,
        autoPanPadding: [24, 24],
        closeButton: true,
        className: "agency-map-popup-root",
        pane: "agencyPopup",
      });
      m.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
      });
      m.addTo(layer);
    }
  }, [ready, points]);

  useEffect(() => {
    const map = mapRef.current;
    const circle = circleRef.current;
    if (!ready || !map || !circle) return;

    if (!center) {
      circle.setStyle({ opacity: 0, fillOpacity: 0 });
      markerRef.current?.remove();
      return;
    }

    circle.setLatLng([center.lat, center.lng]);
    circle.setRadius(radiusKm * 1000);
    circle.setStyle({ opacity: 1, fillOpacity: AREA_FILL });
    markerRef.current?.setLatLng([center.lat, center.lng]).addTo(map);
  }, [ready, center, radiusKm]);

  useEffect(() => {
    const map = mapRef.current;
    const circle = circleRef.current;
    if (!ready || !map || !circle || !fitToken) return;
    map.closePopup();
    map.fitBounds(circle.getBounds().pad(0.08), {
      animate: true,
      duration: 0.5,
    });
  }, [ready, fitToken]);

  return (
    <>
      <div ref={elRef} className="absolute inset-0 bg-muted" />
      <AnimatePresence>
        {!ready ? (
          <motion.div
            key="loading"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: EASE }}
            className="pointer-events-none absolute inset-0 z-[500] flex items-center justify-center bg-muted text-sm text-foreground/50"
          >
            Ładowanie mapy…
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}

/** Panel mapy nad filtrami; aktywny obszar zastępuje pole „miasto”. */
/** Wysokość mapy zależna od rozmiaru modułu „Mapa ofert”. */
const MAP_HEIGHT = {
  small: "h-56 sm:h-64",
  medium: "h-72 sm:h-[26rem]",
  large: "h-96 sm:h-[36rem]",
} as const;

export function PropertyMap({
  properties,
  defaultOpen = false,
  size = "medium",
}: {
  properties: PropertyListItem[];
  defaultOpen?: boolean;
  size?: keyof typeof MAP_HEIGHT;
}) {
  const { t } = useLocale();
  const searchParams = useSearchParams();
  const query = searchParams.toString();

  const urlFilters = useMemo(
    () => filtersFromSearchParams(new URLSearchParams(query)),
    [query],
  );

  const urlArea = useMemo<OffersMapArea | null>(() => {
    if (!urlFilters.lat || !urlFilters.lng) return null;
    return {
      lat: Number(urlFilters.lat),
      lng: Number(urlFilters.lng),
      radiusKm: urlFilters.radius_km
        ? Number(urlFilters.radius_km)
        : DEFAULT_RADIUS_KM,
    };
  }, [urlFilters.lat, urlFilters.lng, urlFilters.radius_km]);

  const storeArea = useSyncExternalStore(
    subscribeOffersMapArea,
    getOffersMapArea,
    () => urlArea,
  );
  const liveFilters = useSyncExternalStore(
    subscribeOffersFilters,
    getOffersFilters,
    () => urlFilters,
  );
  const [hydrated, setHydrated] = useState(false);
  // Po hydracji wyłącznie store — inaczej clear + replaceState wracałby do starego URL z useSearchParams.
  const area = hydrated ? storeArea : urlArea;

  const [draftRadius, setDraftRadius] = useState<number | null>(null);
  const mapActive = area !== null;
  const center = area ? { lat: area.lat, lng: area.lng } : null;
  const radius = draftRadius ?? area?.radiusKm ?? DEFAULT_RADIUS_KM;

  const storeOpen = useSyncExternalStore(
    subscribeOffersMapArea,
    getOffersMapOpen,
    () => defaultOpen,
  );
  const [openBootstrapped, setOpenBootstrapped] = useState(false);
  const open = openBootstrapped ? storeOpen : defaultOpen || storeOpen;

  const [label, setLabel] = useState<{ key: string; city: string } | null>(
    null,
  );

  function setOpen(next: boolean) {
    setOffersMapOpen(next);
    setOpenBootstrapped(true);
    // Zamknięcie mapy → wyszukiwanie klasyczne; lista na dole bez obszaru geo.
    if (!next) {
      setDraftRadius(null);
      setOffersMapArea(null);
      syncOffersUrl();
    }
  }
  const commitTimer = useRef<number | null>(null);
  const radiusRef = useRef(radius);

  const centerKey = center ? `${center.lat},${center.lng}` : "";
  const areaLabel = label?.key === centerKey ? label.city : "";

  const points = useMemo<MapPoint[]>(() => {
    // Przy aktywnej mapie lokalizację bierze okrąg — nie filtr miasta.
    const f = area ? { ...liveFilters, city: "" } : liveFilters;
    const out: MapPoint[] = [];
    for (const item of properties) {
      if (!propertyMatchesFilters(item, f, null)) continue;
      const c = item.location?.coordinates?.coordinates;
      if (!c || c.length < 2) continue;
      const lat = c[1];
      const lng = c[0];
      const inRadius =
        !center || distanceKm(center, { lat, lng }) <= radius + 0.01;
      out.push({
        id: item.id,
        lat,
        lng,
        slug: item.slug,
        title: item.title,
        type: String(item.property_type),
        transaction: String(item.transaction_type),
        price: item.price,
        currency: String(item.currency),
        area: item.area ?? null,
        rooms: item.rooms ?? null,
        city: item.location?.city ?? null,
        image: mainImage(item),
        description: item.description_short?.trim() || "",
        inRadius,
      });
    }
    return out;
  }, [properties, liveFilters, area, center, radius]);

  const inCount = points.filter((p) => p.inRadius).length;
  const outCount = points.length - inCount;

  useEffect(() => {
    radiusRef.current = radius;
  }, [radius]);

  // Seed store z URL przy pierwszym wejściu (shareable link z lat/lng).
  useEffect(() => {
    seedOffersFilters(urlFilters);
    if (getOffersMapArea() === null && urlArea) setOffersMapArea(urlArea);
    if (defaultOpen && !getOffersMapOpen()) setOffersMapOpen(true);
    setHydrated(true);
    setOpenBootstrapped(true);
  }, [urlArea, urlFilters, defaultOpen]);

  useEffect(() => {
    return () => {
      if (commitTimer.current) window.clearTimeout(commitTimer.current);
    };
  }, []);

  const applyArea = useCallback(
    (lat: number, lng: number, radiusKm: number) => {
      const next: OffersMapArea = { lat, lng, radiusKm };
      setDraftRadius(null);
      setOffersMapArea(next);
      // Mapa zamiast miasta — płynne przełączenie trybu wyszukiwania.
      if (getOffersFilters().city) patchOffersFilters({ city: "" });
      syncOffersUrl();
    },
    [],
  );

  const onPick = useCallback(
    (lat: number, lng: number) => {
      applyArea(lat, lng, radiusRef.current || DEFAULT_RADIUS_KM);
    },
    [applyArea],
  );

  useEffect(() => {
    if (!centerKey || areaLabel) return;
    let cancelled = false;

    async function run() {
      const [lat, lng] = centerKey.split(",").map(Number);
      const city = await cityLabelFor(lat, lng);
      if (!cancelled && city) setLabel({ key: centerKey, city });
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [centerKey, areaLabel]);

  function onRadiusChange(km: number) {
    setDraftRadius(km);
    radiusRef.current = km;
    if (!center) return;
    if (commitTimer.current) window.clearTimeout(commitTimer.current);
    commitTimer.current = window.setTimeout(() => {
      const next: OffersMapArea = {
        lat: center.lat,
        lng: center.lng,
        radiusKm: km,
      };
      setDraftRadius(null);
      setOffersMapArea(next);
      syncOffersUrl();
    }, 300);
  }

  function clearArea() {
    setDraftRadius(null);
    setOffersMapArea(null);
    syncOffersUrl();
  }

  const typeHint = liveFilters.property_type
    ? propertyTypeLabel(liveFilters.property_type)
    : "wszystkie rodzaje nieruchomości";
  const areaText = `${areaLabel}  · ${radius} km`;

  return (
    <AnimatePresence initial={false}>
      {!open ? (
        <Collapse key="trigger">
          <div className="flex flex-wrap items-center gap-3">
            <motion.button
              type="button"
              onClick={() => setOpen(true)}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.985 }}
              transition={{ type: "spring", stiffness: 380, damping: 24 }}
              className="group relative inline-flex w-full items-center gap-3 overflow-hidden rounded-agency bg-primary px-4 py-3.5 text-left text-background shadow-md sm:w-auto sm:min-w-[300px]"
            >
              <span
                aria-hidden
                className="pointer-events-none absolute -left-6 top-1/2 h-28 w-28 -translate-y-1/2 rounded-full bg-accent/45 blur-2xl"
              />
              <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-agency bg-background/15 ring-1 ring-background/25">
                <MapPinIcon className="h-5 w-5" />
              </span>
              <span className="relative min-w-0 flex-1">
                <span className="block text-sm font-semibold tracking-tight">
                  {t("public.map.open")}
                </span>
                <span className="block truncate text-xs text-background/70">
                  {mapActive ? areaText : t("public.map.openHint")}
                </span>
              </span>
              {mapActive ? (
                <span className="relative shrink-0 rounded-full bg-accent px-2.5 py-1 text-[11px] font-semibold text-primary">
                  aktywna
                </span>
              ) : (
                <motion.span
                  aria-hidden
                  className="relative text-lg leading-none text-background/85"
                  animate={{ x: [0, 4, 0] }}
                  transition={{
                    repeat: Infinity,
                    duration: 1.4,
                    ease: "easeInOut",
                  }}
                >
                  →
                </motion.span>
              )}
            </motion.button>

            {mapActive ? (
              <button
                type="button"
                onClick={clearArea}
                className="text-sm text-foreground/55 underline-offset-2 transition hover:text-primary hover:underline"
              >
                Wyczyść obszar
              </button>
            ) : null}
          </div>
        </Collapse>
      ) : (
        <Collapse key="panel">
          <section
            role="region"
            aria-label="Mapa ofert, wybór obszaru wyszukiwania"
            className="overflow-hidden rounded-agency border border-primary/10 bg-background shadow-lg"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 bg-primary px-4 py-3 text-background">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-agency bg-background/15 ring-1 ring-background/20">
                  <MapPinIcon className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold tracking-tight">
                    {t("public.map.open")}
                  </p>
                  <p className="truncate text-xs text-background/70">
                    {`Obszar: ${areaText}`}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {mapActive ? (
                  <button
                    type="button"
                    onClick={clearArea}
                    className="rounded-agency border border-background/25 px-3 py-1.5 text-sm text-background/85 transition hover:bg-background/10"
                  >
                    Wyczyść
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-agency bg-background px-3 py-1.5 text-sm font-medium text-primary transition hover:bg-accent"
                >
                  {t("public.map.close")}
                </button>
              </div>
            </div>

            <div className="flex flex-col lg:flex-row lg:items-stretch">
              <div className={`relative min-w-0 flex-1 ${MAP_HEIGHT[size]}`}>
                <MapCanvas
                  points={points}
                  center={center}
                  radiusKm={radius}
                  fitToken={center ? `${centerKey}|${radius}` : ""}
                  onPick={onPick}
                />

                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.15, duration: 0.3, ease: EASE }}
                  className="absolute bottom-3 left-3 right-3 z-[600] rounded-agency border border-primary/10 bg-background/95 px-3 py-2.5 shadow-md backdrop-blur sm:left-auto sm:right-3 sm:w-72"
                >
                  <label className="flex flex-col gap-2 text-xs text-foreground/60">
                    <span className="flex items-center justify-between font-medium text-primary">
                      Promień
                      <span className="tabular-nums">{radius} km</span>
                    </span>
                    <input
                      type="range"
                      min={MIN_RADIUS_KM}
                      max={MAX_RADIUS_KM}
                      step={1}
                      value={radius}
                      onChange={(e) => onRadiusChange(Number(e.target.value))}
                      className="w-full accent-primary"
                    />
                  </label>
                </motion.div>
              </div>

              <aside
                className="shrink-0 border-t border-primary/10 bg-primary/[0.02] lg:w-72 lg:overflow-y-auto lg:border-l lg:border-t-0 xl:w-80"
                aria-label="Filtry ofert"
              >
                <Suspense
                  fallback={
                    <div
                      className="h-40 animate-pulse bg-primary/[0.04] lg:h-full"
                      aria-hidden
                    />
                  }
                >
                  <PropertyFiltersForm layout="sidebar" size="small" />
                </Suspense>
              </aside>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-primary/8 px-4 py-2.5 text-xs text-foreground/50">
              <span>
                {typeHint} · w obszarze {inCount}
                {mapActive && outCount > 0 ? ` · poza ${outCount}` : ""}
              </span>
            </div>
          </section>
        </Collapse>
      )}
    </AnimatePresence>
  );
}
