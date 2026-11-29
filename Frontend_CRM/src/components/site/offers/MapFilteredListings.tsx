"use client";

/**
 * Lista ofert filtruje się po stronie klienta (filtry + obszar mapy)
 * w czasie rzeczywistym — bez przeładowania strony.
 */

import { useMemo, useSyncExternalStore, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  PropertyCard,
  type PropertyCardVariant,
} from "@/components/site/offers/PropertyCard";
import type { PropertyListItem } from "@/types";
import {
  getOffersMapArea,
  subscribeOffersMapArea,
  type OffersMapArea,
} from "@/lib/site/offers-map-area";
import {
  filterProperties,
  getOffersFilters,
  seedOffersFilters,
  subscribeOffersFilters,
} from "@/lib/site/offers-filters";
import type { PropertyFilters } from "@/lib/site/property-ui";
import { useLocale } from "@/lib/i18n";
import type { ModuleSize } from "@/lib/site/layout";

function gridClass(size: ModuleSize, columns: number): string {
  if (size === "small") return "gap-3 sm:grid-cols-2";
  if (size === "large") return "gap-6 md:grid-cols-2";
  if (columns === 2) return "gap-4 sm:grid-cols-2";
  if (columns === 4) return "gap-4 sm:grid-cols-2 lg:grid-cols-4";
  return "gap-4 sm:grid-cols-2 lg:grid-cols-3";
}

export function MapFilteredListings({
  allProperties,
  ssrProperties,
  initialArea,
  initialFilters,
  limit,
  size,
  columns,
  emptySlot,
  showCount = true,
  countClassName = "text-sm",
}: {
  allProperties: PropertyListItem[];
  ssrProperties: PropertyListItem[];
  initialArea: OffersMapArea | null;
  initialFilters: PropertyFilters;
  limit: number;
  size: ModuleSize;
  columns?: number;
  emptySlot: ReactNode;
  showCount?: boolean;
  countClassName?: string;
}) {
  const { t } = useLocale();

  // Seed synchronicznie na kliencie — spójna hydracja z SSR.
  if (typeof window !== "undefined") {
    seedOffersFilters(initialFilters);
  }

  const area = useSyncExternalStore(
    subscribeOffersMapArea,
    getOffersMapArea,
    () => initialArea,
  );
  const filters = useSyncExternalStore(
    subscribeOffersFilters,
    getOffersFilters,
    () => initialFilters,
  );

  const filtered = useMemo(() => {
    if (typeof window === "undefined") return ssrProperties;
    return filterProperties(allProperties, filters, area);
  }, [allProperties, filters, area, ssrProperties]);

  const items = filtered.slice(0, limit);
  const variant: PropertyCardVariant =
    size === "small" ? "compact" : size === "large" ? "large" : "card";
  const cols = Number(columns) || 3;

  return (
    <>
      {showCount ? (
        <p className={countClassName}>
          {filtered.length > 0
            ? t("public.listings.count", { count: filtered.length })
            : t("public.listings.none")}
        </p>
      ) : null}
      {items.length === 0 ? (
        emptySlot
      ) : (
        <motion.div
          layout
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className={`grid text-left ${gridClass(size, cols)}`}
        >
          <AnimatePresence initial={false} mode="popLayout">
            {items.map((item) => (
              <motion.div
                key={item.id}
                layout
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.97 }}
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              >
                <PropertyCard item={item} variant={variant} />
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>
      )}
    </>
  );
}
