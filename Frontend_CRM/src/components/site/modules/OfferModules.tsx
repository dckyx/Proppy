/** Moduły strony publicznej: featured, listings, filters, map */
import Link from "next/link";
import { Suspense } from "react";
import { EditableText } from "@/components/site/editor/EditableText";
import { PropertyFiltersForm } from "@/components/site/offers/PropertyFiltersForm";
import { PropertyMap } from "@/components/site/offers/PropertyMap";
import { MapFilteredListings } from "@/components/site/offers/MapFilteredListings";
import type { ModuleCtx } from "./module-ctx";
import { ModuleFrame, PropertyGrid, Inert } from "./module-ui";

export function FeaturedModule(ctx: ModuleCtx<"featured">) {
  const {
    module,
    properties,
    t,
    tx,
    style,
    size,
    tone,
    center,
    heading,
    id,
    show,
  } = ctx;
  const p = module.props;
  const limit = Math.min(Math.max(Number(p.limit) || 3, 1), 12);
  const featured = properties.slice(0, limit);
  return (
    <ModuleFrame style={style}>
      <div
        className={`mb-6 flex flex-wrap items-end gap-4 ${center ? "flex-col items-center" : "justify-between"}`}
      >
        <div>
          <EditableText
            moduleId={id}
            field="title"
            value={tx(p.title)}
            as="h2"
            className={`block font-heading font-semibold ${heading} ${tone.heading}`}
          />
          {show(p.subtitle) ? (
            <EditableText
              moduleId={id}
              field="subtitle"
              value={tx(p.subtitle)}
              as="p"
              className={`mt-1 block text-sm ${tone.muted}`}
            />
          ) : null}
        </div>
        <Link
          href="/oferty"
          className={`text-sm font-medium underline-offset-4 hover:underline ${tone.link}`}
        >
          {t("public.listings.all")}
        </Link>
      </div>
      {featured.length === 0 ? (
        <div className="rounded-agency border border-dashed border-current/20 px-6 py-12 text-center text-sm opacity-60">
          {t("public.listings.noneFeatured")}
        </div>
      ) : (
        <PropertyGrid
          items={featured}
          size={size}
          columns={Number(p.columns) || 3}
        />
      )}
    </ModuleFrame>
  );
}

export function ListingsModule(ctx: ModuleCtx<"listings">) {
  const {
    module,
    properties,
    mapProperties,
    mapArea,
    initialFilters,
    tx,
    style,
    size,
    tone,
    center,
    id,
  } = ctx;
  const p = module.props;
  const limit = Math.min(Math.max(Number(p.limit) || 24, 1), 60);
  const allForMap = mapProperties ?? properties;
  return (
    <ModuleFrame style={style}>
      <header className={`mb-6 space-y-1 ${center ? "text-center" : ""}`}>
        <EditableText
          moduleId={id}
          field="title"
          value={tx(p.title)}
          as="h1"
          className={`block font-heading font-semibold tracking-tight ${size === "large" ? "text-4xl" : size === "small" ? "text-xl" : "text-3xl"} ${tone.heading}`}
        />
      </header>
      <MapFilteredListings
        allProperties={allForMap}
        ssrProperties={properties}
        initialArea={mapArea ?? null}
        initialFilters={initialFilters}
        limit={limit}
        size={size}
        columns={Number(p.columns) || 3}
        showCount={p.showCount !== false}
        countClassName={`mb-6 text-sm ${tone.muted}`}
        emptySlot={
          <div className="rounded-agency border border-dashed border-current/20 px-6 py-16 text-center text-sm opacity-70">
            <EditableText
              moduleId={id}
              field="emptyText"
              value={tx(p.emptyText)}
              multiline
            />
          </div>
        }
      />
    </ModuleFrame>
  );
}

export function FiltersModule(ctx: ModuleCtx<"filters">) {
  const { module, filtersKey, editing, tx, style, size } = ctx;
  const p = module.props;
  return (
    <ModuleFrame style={style}>
      <Inert editing={editing}>
        <Suspense
          fallback={
            <div
              className="h-24 animate-pulse rounded-agency bg-primary/8"
              aria-hidden
            />
          }
        >
          <PropertyFiltersForm
            key={filtersKey}
            size={size}
            title={tx(p.title)}
            description={tx(p.description)}
          />
        </Suspense>
      </Inert>
    </ModuleFrame>
  );
}

export function MapModule(ctx: ModuleCtx<"map">) {
  const { module, properties, mapProperties, editing, style, size } = ctx;
  const p = module.props;
  return (
    <ModuleFrame style={style} className="text-left">
      <Inert editing={editing}>
        <Suspense
          fallback={
            <div
              className="h-16 animate-pulse rounded-agency bg-primary/8"
              aria-hidden
            />
          }
        >
          <PropertyMap
            // zmiana ustawienia "otwarta od razu" w edytorze ustawia nowy stan początkowy
            key={p.openByDefault ? "open" : "closed"}
            properties={mapProperties ?? properties}
            defaultOpen={!!p.openByDefault}
            size={size}
          />
        </Suspense>
      </Inert>
    </ModuleFrame>
  );
}
