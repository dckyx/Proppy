"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { AnimatePresence } from "motion/react";
import { Collapse } from "@/components/ui/Collapse";
import { useLocale } from "@/lib/i18n";
import {
  filtersFromSearchParams,
  type PropertyFilters,
} from "@/lib/site/property-ui";
import {
  getOffersMapOpen,
  setOffersMapArea,
  setOffersMapOpen,
  subscribeOffersMapArea,
} from "@/lib/site/offers-map-area";
import {
  getOffersFilters,
  resetOffersFiltersSeed,
  seedOffersFilters,
  setOffersFilters,
  subscribeOffersFilters,
  syncOffersUrl,
} from "@/lib/site/offers-filters";
import { useSearchParams } from "next/navigation";

type FiltersSize = "small" | "medium" | "large";

const SIZE_CLASS: Record<
  FiltersSize,
  { form: string; field: string; heading: string }
> = {
  small: {
    form: "gap-2 p-3",
    field: "px-2.5 py-1.5 text-sm",
    heading: "",
  },
  medium: {
    form: "gap-3 p-4",
    field: "px-3 py-2",
    heading: "text-lg",
  },
  large: {
    form: "gap-4 p-6 sm:p-8",
    field: "px-4 py-3 text-base",
    heading: "text-2xl",
  },
};

type FiltersLayout = "page" | "sidebar";

/** Główne filtry — zmiany od razu filtrują listę i mapę (bez „Szukaj”). */
export function PropertyFiltersForm({
  size = "medium",
  title,
  description,
  layout = "page",
}: {
  size?: FiltersSize;
  title?: string;
  description?: string;
  layout?: FiltersLayout;
} = {}) {
  const { t } = useLocale();
  const heading = title ?? t("public.filters.title");
  const blurb = description ?? t("public.filters.description");
  const sizeClass = SIZE_CLASS[size];
  const searchParams = useSearchParams();
  const cityTimer = useRef<number | null>(null);

  // Stabilny snapshot SSR — nowy obiekt w getServerSnapshot = infinite loop.
  const searchKey = searchParams.toString();
  const serverFilters = useMemo(
    () => filtersFromSearchParams(new URLSearchParams(searchKey)),
    [searchKey],
  );

  const storeFilters = useSyncExternalStore(
    subscribeOffersFilters,
    getOffersFilters,
    () => serverFilters,
  );

  const [filters, setFilters] = useState<PropertyFilters>(storeFilters);

  useEffect(() => {
    seedOffersFilters(serverFilters);
  }, [serverFilters]);

  useEffect(() => {
    setFilters(storeFilters);
  }, [storeFilters]);

  const mapOpen = useSyncExternalStore(
    subscribeOffersMapArea,
    getOffersMapOpen,
    () => false,
  );

  const apply = useCallback((next: PropertyFilters) => {
    setFilters(next);
    setOffersFilters(next);
    syncOffersUrl(next);
  }, []);

  const set = useCallback(
    <K extends keyof PropertyFilters>(key: K, value: PropertyFilters[K]) => {
      const next = { ...filters, [key]: value };
      if (key === "city") {
        setFilters(next);
        if (cityTimer.current) window.clearTimeout(cityTimer.current);
        cityTimer.current = window.setTimeout(() => {
          // Wpisanie miasta → przełączenie z mapy na wyszukiwanie tekstowe.
          if (String(value ?? "").trim()) {
            setOffersMapArea(null);
          }
          setOffersFilters(next);
          syncOffersUrl(next);
        }, 280);
        return;
      }
      apply(next);
    },
    [apply, filters],
  );

  useEffect(() => {
    return () => {
      if (cityTimer.current) window.clearTimeout(cityTimer.current);
    };
  }, []);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const city = filters.city?.trim() || "";
    if (city) setOffersMapArea(null);
    apply({ ...filters, city });
  }

  function onReset() {
    if (cityTimer.current) window.clearTimeout(cityTimer.current);
    const next: PropertyFilters = {};
    resetOffersFiltersSeed();
    setOffersMapArea(null);
    setOffersFilters(next);
    setFilters(next);
    syncOffersUrl(next);
  }

  function restoreClassicSearch() {
    setOffersMapOpen(false);
    setOffersMapArea(null);
    syncOffersUrl(filters);
  }

  const fieldClass = `w-full rounded-agency border border-primary/15 bg-background ${
    layout === "sidebar" ? "px-2.5 py-1.5 text-sm" : sizeClass.field
  }`;

  const fields = (
    <>
      <label className="space-y-1 text-sm">
        <span className="text-xs text-foreground/50">
          {t("public.filters.type")}
        </span>
        <select
          value={filters.property_type ?? ""}
          onChange={(e) =>
            set(
              "property_type",
              e.target.value as PropertyFilters["property_type"],
            )
          }
          className={fieldClass}
        >
          <option value="">{t("property.allTypes")}</option>
          <option value="flat">{t("property.type.flat")}</option>
          <option value="house">{t("property.type.house")}</option>
          <option value="plot">{t("property.type.plot")}</option>
        </select>
      </label>

      <label className="space-y-1 text-sm">
        <span className="text-xs text-foreground/50">
          {t("public.filters.transaction")}
        </span>
        <select
          value={filters.transaction_type ?? ""}
          onChange={(e) =>
            set(
              "transaction_type",
              e.target.value as PropertyFilters["transaction_type"],
            )
          }
          className={fieldClass}
        >
          <option value="">{t("property.allTransactions")}</option>
          <option value="sale">{t("property.transaction.sale")}</option>
          <option value="rent">{t("property.transaction.rent")}</option>
          <option value="lease">{t("property.transaction.lease")}</option>
        </select>
      </label>

      {layout === "page" ? (
        <label className="space-y-1 text-sm">
          <span className="text-xs text-foreground/50">
            {t("public.filters.city")}
          </span>
          <input
            value={filters.city ?? ""}
            onChange={(e) => set("city", e.target.value)}
            placeholder={t("public.filters.cityPlaceholder")}
            className={fieldClass}
          />
        </label>
      ) : null}

      <label className="space-y-1 text-sm">
        <span className="text-xs text-foreground/50">
          {t("public.filters.priceFrom")}
        </span>
        <input
          type="number"
          min={0}
          value={filters.price_min ?? ""}
          onChange={(e) => set("price_min", e.target.value)}
          className={fieldClass}
        />
      </label>

      <label className="space-y-1 text-sm">
        <span className="text-xs text-foreground/50">
          {t("public.filters.priceTo")}
        </span>
        <input
          type="number"
          min={0}
          value={filters.price_max ?? ""}
          onChange={(e) => set("price_max", e.target.value)}
          className={fieldClass}
        />
      </label>

      <div
        className={`flex items-end gap-2 ${layout === "sidebar" ? "pt-1" : "sm:col-span-2"}`}
      >
        {layout === "page" ? (
          <button
            type="submit"
            className="flex-1 rounded-agency bg-primary px-4 py-2.5 text-sm font-medium text-background transition hover:bg-secondary"
          >
            {t("common.search")}
          </button>
        ) : null}
        <button
          type="button"
          onClick={onReset}
          className={`rounded-agency border border-primary/15 px-3 py-2.5 text-sm text-foreground/60 transition hover:bg-primary/5 ${
            layout === "sidebar" ? "w-full" : ""
          }`}
        >
          {t("common.clear")}
        </button>
      </div>
    </>
  );

  if (layout === "sidebar") {
    return (
      <form
        onSubmit={onSubmit}
        className="flex h-full flex-col gap-3 overflow-y-auto p-3 sm:p-4"
      >
        <div>
          <h3 className="text-sm font-semibold text-primary">
            {t("public.filters.sidebarTitle")}
          </h3>
          <p className="mt-0.5 text-[11px] text-foreground/45">
            Zmiany widać od razu na mapie i liście.
          </p>
        </div>
        {fields}
      </form>
    );
  }

  return (
    <AnimatePresence initial={false}>
      {mapOpen ? (
        <Collapse key="minimized">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-agency border border-primary/10 bg-primary/[0.03] px-4 py-3">
            <p className="text-sm text-foreground/60">
              {t("public.filters.minimized")}
            </p>
            <button
              type="button"
              onClick={restoreClassicSearch}
              className="shrink-0 rounded-agency border border-primary/15 bg-background px-3 py-1.5 text-xs font-medium text-primary transition hover:bg-primary/5"
            >
              {t("public.filters.restore")}
            </button>
          </div>
        </Collapse>
      ) : (
        <Collapse key="classic">
          <form
            onSubmit={onSubmit}
            className={`grid rounded-agency border border-primary/10 bg-background text-left shadow-sm sm:grid-cols-2 lg:grid-cols-4 ${sizeClass.form}`}
          >
            {size !== "small" && (heading || blurb) ? (
              <div className="sm:col-span-2 lg:col-span-4">
                {heading ? (
                  <h2
                    className={`font-heading font-semibold text-primary ${sizeClass.heading}`}
                  >
                    {heading}
                  </h2>
                ) : null}
                {blurb ? (
                  <p
                    className={`mt-0.5 text-foreground/50 ${size === "large" ? "text-sm" : "text-xs"}`}
                  >
                    {blurb}
                  </p>
                ) : null}
              </div>
            ) : null}
            {fields}
          </form>
        </Collapse>
      )}
    </AnimatePresence>
  );
}
