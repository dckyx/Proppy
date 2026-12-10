/** Mapa ofert z filtrowaniem po obszarze */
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
import type { PropertyListItem } from "@/types";
import {
  filtersFromSearchParams,
  mainImage,
  propertyTypeLabel,
} from "@/lib/site/property-ui";
import {
  distanceKm,
  getOffersMapArea,
  getOffersMapOpen,
  setOffersMapArea,
  setOffersMapOpen,
  subscribeOffersMapArea,
  type OffersMapArea,
} from "@/lib/site/offers-map-area";
import {
  getOffersFilters,
  patchOffersFilters,
  propertyMatchesFilters,
  seedOffersFilters,
  subscribeOffersFilters,
  syncOffersUrl,
} from "@/lib/site/offers-filters";
import { PropertyFiltersForm } from "@/components/site/offers/PropertyFiltersForm";
import { useLocale } from "@/lib/i18n";
import { MapCanvas } from "./map/MapCanvas";
import {
  DEFAULT_RADIUS_KM,
  EASE,
  MAX_RADIUS_KM,
  MIN_RADIUS_KM,
  MapPinIcon,
  MapPoint,
  cityLabelFor,
} from "./map/map-helpers";

/** Panel mapy nad filtrami */
/** Wysokość mapy zależy od rozmiaru modułu "Mapa ofert" */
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
  const { t, locale } = useLocale();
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
  // po wczytaniu strony liczy się tylko store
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
    // zamknięcie mapy to zwykłe wyszukiwanie, a lista na dole bez obszaru z mapy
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
    // przy aktywnej mapie lokalizację bierze okrąg, a nie filtr miasta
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

  // dane początkowe z adresu przy pierwszym wejściu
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
      // mapa zamiast miasta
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
    ? propertyTypeLabel(liveFilters.property_type, locale)
    : t("public.map.allTypes");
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
                  {t("public.map.active")}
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
                {t("public.map.clearArea")}
              </button>
            ) : null}
          </div>
        </Collapse>
      ) : (
        <Collapse key="panel">
          <section
            role="region"
            aria-label={t("public.map.regionAria")}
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
                    {t("public.map.area", { area: areaText })}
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
                    {t("common.clear")}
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
              <div
                className={`relative isolate min-w-0 lg:flex-1 ${MAP_HEIGHT[size]}`}
              >
                <MapCanvas
                  points={points}
                  center={center}
                  radiusKm={radius}
                  fitToken={center ? `${centerKey}|${radius}` : ""}
                  onPick={onPick}
                  locale={locale}
                />

                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.15, duration: 0.3, ease: EASE }}
                  className="absolute bottom-3 left-3 right-3 z-[600] rounded-agency border border-primary/10 bg-background/95 px-3 py-2.5 shadow-md backdrop-blur sm:left-auto sm:right-3 sm:w-72"
                >
                  <label className="flex flex-col gap-2 text-xs text-foreground/60">
                    <span className="flex items-center justify-between font-medium text-primary">
                      {t("public.map.radius")}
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
                aria-label={t("public.map.filtersAria")}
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
                {typeHint} · {t("public.map.inArea", { count: inCount })}
                {mapActive && outCount > 0
                  ? ` · ${t("public.map.outside", { count: outCount })}`
                  : ""}
              </span>
            </div>
          </section>
        </Collapse>
      )}
    </AnimatePresence>
  );
}
