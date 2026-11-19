/**
 * Render modułów stron publicznych.
 *
 * Ten sam kod renderuje stronę dla odwiedzających (SSR) i podgląd w edytorze
 * (wtedy `editing` = true, a teksty są edytowalne przez EditableText).
 *
 * Każdy moduł ma rozmiar (Mały / Średni / Duży) i dla każdego rozmiaru
 * własny układ — opis w SIZE_HINTS (lib/site-layout.ts).
 */
import { Suspense } from "react";
import Link from "next/link";
import { ImageIcon, Mail, Phone } from "lucide-react";
import { EditableText } from "@/components/site/EditableText";
import {
  PropertyCard,
  type PropertyCardVariant,
} from "@/components/site/PropertyCard";
import { PropertyFiltersForm } from "@/components/site/PropertyFiltersForm";
import { PropertyMap } from "@/components/site/PropertyMap";
import { MapFilteredListings } from "@/components/site/MapFilteredListings";
import { Reveal } from "@/components/site/Reveal";
import { TeamGrid } from "@/components/site/TeamGrid";
import type { TeamMember } from "@/lib/tenant";
import type { AgencyPublicProfile, PropertyListItem } from "@/types";
import { translate, DEFAULT_LOCALE, type Locale } from "@/lib/i18n";
import { resolveLocalized } from "@/lib/localized";
import type { OffersMapArea } from "@/lib/offers-map-area";
import type { PropertyFilters } from "@/lib/property-ui";
import {
  resolveStyle,
  type ModuleBackground,
  type ModuleSize,
  type ModuleStyle,
  type SiteModule,
} from "@/lib/site-layout";

/** Dane strony ofert — wyniki z filtrów i punkty na mapę. */
export type ListingData = {
  /** Oferty pasujące do filtrów (lista wyników). */
  properties: PropertyListItem[];
  /** Pełny katalog — filtrowanie na żywo po stronie klienta. */
  mapProperties?: PropertyListItem[];
  /** Klucz z query — reset formularza filtrów przy zmianie adresu. */
  filtersKey?: string;
  /** Obszar mapy z URL (SSR) — hydracja listy bez przeładowania. */
  mapArea?: OffersMapArea | null;
  /** Filtry z URL (bez geo) — seed store klienta. */
  initialFilters?: PropertyFilters;
  /** Zespół biura (moduł „Zespół”). */
  team?: TeamMember[];
};

type SiteModulesRendererProps = ListingData & {
  modules: SiteModule[];
  agency: AgencyPublicProfile;
  /** Język chrome UI (treść modułów zostaje bez zmian). */
  locale?: Locale;
};

export function SiteModulesRenderer({
  modules,
  agency,
  locale = DEFAULT_LOCALE,
  ...data
}: SiteModulesRendererProps) {
  const visible = modules.filter((m) => m.enabled !== false);
  return (
    <div className="space-y-12">
      {visible.map((mod, index) => {
        const view = (
          <SiteModuleView
            module={mod}
            agency={agency}
            locale={locale}
            {...data}
          />
        );
        // Pierwszy moduł jest od razu widoczny — animujemy dopiero kolejne.
        return index === 0 ? (
          <div key={mod.id}>{view}</div>
        ) : (
          <Reveal key={mod.id}>{view}</Reveal>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Styl: tło, odstępy, szerokość, wyrównanie                           */
/* ------------------------------------------------------------------ */

const BACKGROUND_CLASS: Record<ModuleBackground, string> = {
  none: "",
  soft: "bg-primary/[0.04]",
  primary:
    "bg-gradient-to-br from-primary via-primary to-secondary text-background",
  dark: "bg-secondary text-background",
  accent: "bg-accent text-primary",
};

const PADDING_CLASS: Record<NonNullable<ModuleStyle["padding"]>, string> = {
  none: "",
  sm: "px-5 py-6 sm:px-8",
  md: "px-6 py-10 sm:px-10",
  lg: "px-6 py-14 sm:px-12 sm:py-20",
};

/** Skala nagłówka sekcji dla rozmiaru modułu. */
const HEADING_SIZE: Record<ModuleSize, string> = {
  small: "text-lg",
  medium: "text-2xl",
  large: "text-3xl sm:text-4xl",
};

/** Kolory tekstu/przycisków zależne od tła (jasne / ciemne / akcent). */
type Tone = {
  dark: boolean;
  heading: string;
  muted: string;
  eyebrow: string;
  button: string;
  ghost: string;
  link: string;
};

function toneFor(bg: ModuleBackground): Tone {
  if (bg === "primary" || bg === "dark") {
    return {
      dark: true,
      heading: "text-background",
      muted: "text-background/75",
      eyebrow: "text-accent",
      button: "bg-accent text-primary hover:brightness-105",
      ghost:
        "border border-background/25 text-background hover:bg-background/10",
      link: "text-accent",
    };
  }
  if (bg === "accent") {
    return {
      dark: false,
      heading: "text-primary",
      muted: "text-primary/75",
      eyebrow: "text-primary/70",
      button: "bg-primary text-background hover:bg-secondary",
      ghost: "border border-primary/25 text-primary hover:bg-primary/5",
      link: "text-primary",
    };
  }
  return {
    dark: false,
    heading: "text-primary",
    muted: "text-foreground/60",
    eyebrow: "text-secondary",
    button: "bg-primary text-background hover:bg-secondary",
    ghost: "border border-primary/20 text-primary hover:bg-primary/5",
    link: "text-primary",
  };
}

function ModuleFrame({
  style,
  className = "",
  children,
}: {
  style: Required<ModuleStyle>;
  className?: string;
  children: React.ReactNode;
}) {
  const full = style.width === "full";
  const outer = [
    "relative overflow-hidden",
    BACKGROUND_CLASS[style.background],
    PADDING_CLASS[style.padding],
    style.align === "center" ? "text-center" : "",
    // Pełna szerokość: wyjście poza kontener strony (max-w-6xl).
    full ? "left-1/2 w-screen max-w-[100vw] -translate-x-1/2" : "",
    !full && style.rounded ? "rounded-agency" : "",
    style.border ? "border border-primary/10" : "",
  ].join(" ");

  const inner = [
    full ? "mx-auto max-w-6xl px-4 sm:px-6" : "",
    style.width === "narrow" ? "max-w-2xl" : "",
    style.width === "narrow" && style.align === "center" ? "mx-auto" : "",
    className,
  ].join(" ");

  return (
    <section className={outer}>
      <div className={inner}>{children}</div>
    </section>
  );
}

/** Siatka ofert — układ zależy od rozmiaru (lista / karty / duże karty). */
function PropertyGrid({
  items,
  size,
  columns,
}: {
  items: PropertyListItem[];
  size: ModuleSize;
  columns: number;
}) {
  const variant: PropertyCardVariant =
    size === "small" ? "compact" : size === "large" ? "large" : "card";
  const grid =
    size === "small"
      ? "gap-3 sm:grid-cols-2"
      : size === "large"
        ? "gap-6 md:grid-cols-2"
        : columns === 2
          ? "gap-4 sm:grid-cols-2"
          : columns === 4
            ? "gap-4 sm:grid-cols-2 lg:grid-cols-4"
            : "gap-4 sm:grid-cols-2 lg:grid-cols-3";
  return (
    <div className={`grid text-left ${grid}`}>
      {items.map((item) => (
        <PropertyCard key={item.id} item={item} variant={variant} />
      ))}
    </div>
  );
}

/** W edytorze widżety interaktywne (mapa, formularz) tylko się wyświetla. */
function Inert({
  editing,
  children,
}: {
  editing: boolean;
  children: React.ReactNode;
}) {
  if (!editing) return <>{children}</>;
  return (
    <div className="pointer-events-none select-none" aria-hidden>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pojedynczy moduł                                                    */
/* ------------------------------------------------------------------ */

type ModuleViewProps = ListingData & {
  module: SiteModule;
  agency: AgencyPublicProfile;
  locale?: Locale;
  /** Tryb edytora — puste pola są widoczne jako miejsca do wpisania tekstu. */
  editing?: boolean;
};

export function SiteModuleView({
  module,
  agency,
  properties,
  mapProperties,
  filtersKey,
  mapArea = null,
  initialFilters = {},
  team = [],
  locale = DEFAULT_LOCALE,
  editing = false,
}: ModuleViewProps) {
  const t = (key: string, vars?: Record<string, string | number>) =>
    translate(locale, key, vars);
  /** Tekst modułu w bieżącym języku (PL/EN z props). */
  const tx = (value: unknown) => resolveLocalized(value, locale);
  const style = resolveStyle(module);
  const size = style.size;
  const tone = toneFor(style.background);
  const center = style.align === "center";
  const rowAlign = center ? "justify-center" : "";
  const blockAlign = center ? "mx-auto" : "";
  const heading = HEADING_SIZE[size];
  const id = module.id;

  // Pole opcjonalne pokazujemy, gdy ma treść albo gdy edytujemy stronę.
  const show = (v: unknown) => editing || !!tx(v).trim();

  switch (module.type) {
    case "hero": {
      const p = module.props;
      const buttonSize =
        size === "large"
          ? "px-7 py-4 text-base"
          : size === "small"
            ? "px-4 py-2 text-sm"
            : "px-5 py-3 text-sm";
      const buttons = (
        <div
          className={`flex flex-wrap gap-3 ${size === "small" ? "" : "mt-8"} ${rowAlign}`}
        >
          {tx(p.ctaPrimaryLabel) ? (
            <Link
              href={p.ctaPrimaryHref || "/oferty"}
              className={`rounded-agency font-semibold transition ${buttonSize} ${tone.button}`}
            >
              <EditableText
                moduleId={id}
                field="ctaPrimaryLabel"
                value={tx(p.ctaPrimaryLabel)}
              />
            </Link>
          ) : null}
          {tx(p.ctaSecondaryLabel) ? (
            <Link
              href={p.ctaSecondaryHref || "/kontakt"}
              className={`rounded-agency font-medium transition ${buttonSize} ${tone.ghost}`}
            >
              <EditableText
                moduleId={id}
                field="ctaSecondaryLabel"
                value={tx(p.ctaSecondaryLabel)}
              />
            </Link>
          ) : null}
        </div>
      );
      const eyebrow = (
        <EditableText
          moduleId={id}
          field="eyebrow"
          value={
            tx(p.eyebrow).trim() ? tx(p.eyebrow) : editing ? "" : agency.name
          }
          placeholder={agency.name}
          as="p"
          className={`font-medium uppercase tracking-[0.18em] ${size === "small" ? "text-xs" : "text-sm"} ${tone.eyebrow}`}
        />
      );

      // Mały: niski pasek, tekst po lewej, przyciski po prawej.
      if (size === "small") {
        return (
          <ModuleFrame
            style={style}
            className={`flex flex-col gap-4 ${center ? "items-center" : "sm:flex-row sm:items-center sm:justify-between"}`}
          >
            <div className="min-w-0">
              {eyebrow}
              <EditableText
                moduleId={id}
                field="headline"
                value={tx(p.headline)}
                as="h1"
                className={`mt-1 block font-heading text-xl font-semibold leading-snug sm:text-2xl ${tone.heading}`}
              />
              {show(p.subline) ? (
                <EditableText
                  moduleId={id}
                  field="subline"
                  value={tx(p.subline)}
                  as="p"
                  className={`mt-1 block text-sm ${tone.muted}`}
                />
              ) : null}
            </div>
            {buttons}
          </ModuleFrame>
        );
      }

      const large = size === "large";
      return (
        <ModuleFrame
          style={style}
          className={
            large
              ? `flex min-h-[24rem] flex-col justify-center sm:min-h-[32rem] ${center ? "items-center" : ""}`
              : ""
          }
        >
          {tone.dark ? (
            <>
              <div
                aria-hidden
                className={`pointer-events-none absolute -right-16 -top-16 rounded-full bg-accent/25 blur-3xl ${large ? "h-96 w-96" : "h-56 w-56"}`}
              />
              <div
                aria-hidden
                className={`pointer-events-none absolute -bottom-24 -left-20 rounded-full bg-background/10 blur-3xl ${large ? "h-80 w-80" : "h-48 w-48"}`}
              />
            </>
          ) : null}
          {eyebrow}
          <EditableText
            moduleId={id}
            field="headline"
            value={tx(p.headline)}
            as="h1"
            className={`mt-4 block font-heading font-semibold leading-tight tracking-tight ${large ? "max-w-4xl text-4xl sm:text-6xl" : "max-w-2xl text-3xl sm:text-5xl"} ${tone.heading} ${blockAlign}`}
          />
          {show(p.subline) ? (
            <EditableText
              moduleId={id}
              field="subline"
              value={tx(p.subline)}
              multiline
              as="p"
              className={`mt-4 block ${large ? "max-w-2xl text-lg sm:text-xl" : "max-w-xl text-base sm:text-lg"} ${tone.muted} ${blockAlign}`}
            />
          ) : null}
          {buttons}
        </ModuleFrame>
      );
    }

    case "featured": {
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

    case "listings": {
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

    case "filters": {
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

    case "map": {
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
                // Zmiana „otwarta od razu” w edytorze → nowy stan początkowy.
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

    case "text": {
      const p = module.props;
      const body =
        size === "small"
          ? "text-sm"
          : size === "large"
            ? "text-lg sm:text-xl"
            : "text-base";
      return (
        <ModuleFrame style={style}>
          <div className={size === "large" ? "space-y-5" : "space-y-3"}>
            <EditableText
              moduleId={id}
              field="title"
              value={tx(p.title)}
              as="h2"
              className={`block font-heading font-semibold ${heading} ${tone.heading}`}
            />
            <EditableText
              moduleId={id}
              field="body"
              value={tx(p.body)}
              multiline
              as="p"
              className={`block whitespace-pre-wrap leading-relaxed ${body} ${tone.muted}`}
            />
          </div>
        </ModuleFrame>
      );
    }

    case "image": {
      const p = module.props;
      const right = p.imagePosition === "right";
      // Mały: miniatura; średni: pół na pół; duży: szerokie zdjęcie nad tekstem.
      const grid =
        size === "small"
          ? right
            ? "md:grid-cols-[1fr_12rem]"
            : "md:grid-cols-[12rem_1fr]"
          : size === "large"
            ? ""
            : "md:grid-cols-2";
      const aspect =
        size === "small"
          ? "aspect-square"
          : size === "large"
            ? "aspect-[21/9]"
            : "aspect-[4/3]";
      return (
        <ModuleFrame style={style}>
          <div
            className={`grid items-center ${size === "small" ? "gap-5" : "gap-8"} ${grid}`}
          >
            <div className={right && size !== "large" ? "md:order-last" : ""}>
              {p.imageUrl ? (
                // Zwykłe <img> — adres podaje użytkownik, dowolna domena.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={p.imageUrl}
                  alt={tx(p.title) || ""}
                  className={`w-full rounded-agency object-cover ${aspect}`}
                />
              ) : (
                <div
                  className={`flex w-full flex-col items-center justify-center gap-2 rounded-agency bg-gradient-to-br from-primary/15 to-accent/25 text-sm opacity-80 ${aspect}`}
                >
                  <ImageIcon size={28} strokeWidth={1.5} aria-hidden />
                  {editing && size !== "small" ? (
                    <span>Wklej adres zdjęcia w panelu „Treść”</span>
                  ) : null}
                </div>
              )}
            </div>
            <div
              className={
                size === "large" ? "mx-auto max-w-3xl space-y-4" : "space-y-3"
              }
            >
              <EditableText
                moduleId={id}
                field="title"
                value={tx(p.title)}
                as="h2"
                className={`block font-heading font-semibold ${heading} ${tone.heading}`}
              />
              {show(p.body) ? (
                <EditableText
                  moduleId={id}
                  field="body"
                  value={tx(p.body)}
                  multiline
                  as="p"
                  className={`block leading-relaxed ${size === "small" ? "text-sm" : size === "large" ? "text-lg" : "text-base"} ${tone.muted}`}
                />
              ) : null}
              {tx(p.buttonLabel) ? (
                <div className={`flex pt-2 ${rowAlign}`}>
                  <Link
                    href={p.buttonHref || "/kontakt"}
                    className={`inline-flex rounded-agency px-5 py-3 text-sm font-medium transition ${tone.button}`}
                  >
                    <EditableText
                      moduleId={id}
                      field="buttonLabel"
                      value={tx(p.buttonLabel)}
                    />
                  </Link>
                </div>
              ) : null}
            </div>
          </div>
        </ModuleFrame>
      );
    }

    case "stats": {
      const p = module.props;
      const items = Array.isArray(p.items) ? p.items : [];

      // Mały: jeden pasek „liczba + opis” obok siebie.
      if (size === "small") {
        return (
          <ModuleFrame style={style}>
            {show(p.title) ? (
              <EditableText
                moduleId={id}
                field="title"
                value={tx(p.title)}
                placeholder="Tytuł sekcji (opcjonalnie)"
                as="h2"
                className={`mb-3 block font-heading text-base font-semibold ${tone.heading}`}
              />
            ) : null}
            <dl
              className={`flex flex-wrap items-baseline gap-x-8 gap-y-2 ${rowAlign}`}
            >
              {items.map((item, i) => (
                <div key={i} className="flex items-baseline gap-2">
                  <EditableText
                    moduleId={id}
                    field={`items.${i}.value`}
                    value={tx(item.value)}
                    as="dt"
                    className={`font-heading text-xl font-semibold ${tone.heading}`}
                  />
                  <EditableText
                    moduleId={id}
                    field={`items.${i}.label`}
                    value={tx(item.label)}
                    as="dd"
                    className={`text-sm ${tone.muted}`}
                  />
                </div>
              ))}
            </dl>
          </ModuleFrame>
        );
      }

      const large = size === "large";
      const cols =
        items.length >= 4
          ? "lg:grid-cols-4"
          : items.length === 3
            ? "sm:grid-cols-3"
            : "sm:grid-cols-2";
      return (
        <ModuleFrame style={style}>
          {show(p.title) ? (
            <EditableText
              moduleId={id}
              field="title"
              value={tx(p.title)}
              placeholder="Tytuł sekcji (opcjonalnie)"
              as="h2"
              className={`mb-8 block font-heading font-semibold ${heading} ${tone.heading}`}
            />
          ) : null}
          <dl
            className={`grid grid-cols-2 ${large ? "gap-10" : "gap-6"} ${cols}`}
          >
            {items.map((item, i) => (
              <div key={i} className="space-y-1">
                <EditableText
                  moduleId={id}
                  field={`items.${i}.value`}
                  value={tx(item.value)}
                  as="dt"
                  className={`block font-heading font-semibold ${large ? "text-5xl sm:text-6xl" : "text-3xl sm:text-4xl"} ${tone.heading}`}
                />
                <EditableText
                  moduleId={id}
                  field={`items.${i}.label`}
                  value={tx(item.label)}
                  as="dd"
                  className={`block ${large ? "text-base" : "text-sm"} ${tone.muted}`}
                />
              </div>
            ))}
          </dl>
        </ModuleFrame>
      );
    }

    case "cta": {
      const p = module.props;
      const button = tx(p.buttonLabel) ? (
        <Link
          href={p.buttonHref || "/kontakt"}
          className={`inline-flex shrink-0 rounded-agency font-medium transition ${size === "large" ? "px-7 py-4 text-base" : "px-5 py-3 text-sm"} ${tone.button}`}
        >
          <EditableText
            moduleId={id}
            field="buttonLabel"
            value={tx(p.buttonLabel)}
          />
        </Link>
      ) : null;

      // Mały: pasek — tekst po lewej, przycisk po prawej.
      if (size === "small") {
        return (
          <ModuleFrame
            style={style}
            className={`flex flex-col gap-4 ${center ? "items-center" : "sm:flex-row sm:items-center sm:justify-between"}`}
          >
            <div className="min-w-0">
              <EditableText
                moduleId={id}
                field="title"
                value={tx(p.title)}
                as="h2"
                className={`block font-heading text-lg font-semibold ${tone.heading}`}
              />
              {show(p.body) ? (
                <EditableText
                  moduleId={id}
                  field="body"
                  value={tx(p.body)}
                  as="p"
                  className={`mt-0.5 block text-sm ${tone.muted}`}
                />
              ) : null}
            </div>
            {button}
          </ModuleFrame>
        );
      }

      // Duży: wyśrodkowany baner niezależnie od wyrównania.
      const large = size === "large";
      return (
        <ModuleFrame
          style={style}
          className={large ? "py-6 text-center sm:py-10" : ""}
        >
          <EditableText
            moduleId={id}
            field="title"
            value={tx(p.title)}
            as="h2"
            className={`block font-heading font-semibold ${large ? "mx-auto max-w-3xl text-3xl sm:text-5xl" : "text-2xl"} ${tone.heading}`}
          />
          {show(p.body) ? (
            <EditableText
              moduleId={id}
              field="body"
              value={tx(p.body)}
              multiline
              as="p"
              className={`mt-3 block ${large ? "mx-auto max-w-2xl text-lg" : `max-w-xl text-sm ${blockAlign}`} ${tone.muted}`}
            />
          ) : null}
          {button ? (
            <div className={`mt-6 flex ${large ? "justify-center" : rowAlign}`}>
              {button}
            </div>
          ) : null}
        </ModuleFrame>
      );
    }

    case "team": {
      const p = module.props;
      const pl = locale === "pl";
      return (
        <ModuleFrame style={style}>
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
              className={`mt-2 block text-base ${tone.muted}`}
            />
          ) : null}
          <div className="mt-8">
            <TeamGrid
              team={team}
              size={size}
              pl={pl}
              showContacts={p.showContacts !== false}
              emptyText={
                pl ? "Brak osób do wyświetlenia." : "Nobody to show yet."
              }
            />
          </div>
        </ModuleFrame>
      );
    }

    case "contact": {
      const p = module.props;
      const hasEmail = p.showEmail !== false && !!agency.email;
      const hasPhone = p.showPhone !== false && !!agency.phone;
      const missing =
        editing && !hasEmail && !hasPhone ? (
          <p className={`text-sm ${tone.muted}`}>
            Uzupełnij e-mail lub telefon w Ustawieniach biura.
          </p>
        ) : null;

      // Mały: jedna linia — tytuł i dane obok siebie.
      if (size === "small") {
        return (
          <ModuleFrame
            style={style}
            className={`flex flex-wrap items-center gap-x-6 gap-y-2 text-sm ${rowAlign}`}
          >
            <EditableText
              moduleId={id}
              field="title"
              value={tx(p.title)}
              as="h2"
              className={`font-heading text-base font-semibold ${tone.heading}`}
            />
            {hasEmail ? (
              <a
                href={`mailto:${agency.email}`}
                className={`inline-flex items-center gap-1.5 font-medium hover:underline ${tone.link}`}
              >
                <Mail size={14} strokeWidth={1.75} aria-hidden />
                {agency.email}
              </a>
            ) : null}
            {hasPhone ? (
              <a
                href={`tel:${agency.phone}`}
                className={`inline-flex items-center gap-1.5 font-medium hover:underline ${tone.link}`}
              >
                <Phone size={14} strokeWidth={1.75} aria-hidden />
                {agency.phone}
              </a>
            ) : null}
            {missing}
          </ModuleFrame>
        );
      }

      // Duży: kafelki e-mail / telefon.
      if (size === "large") {
        const tile = `flex items-center gap-4 rounded-agency border p-6 text-left transition ${tone.dark ? "border-background/20 hover:bg-background/10" : "border-primary/10 bg-background hover:border-accent/50 hover:shadow-md"}`;
        return (
          <ModuleFrame style={style}>
            <EditableText
              moduleId={id}
              field="title"
              value={tx(p.title)}
              as="h2"
              className={`block font-heading font-semibold ${heading} ${tone.heading}`}
            />
            {show(p.body) ? (
              <EditableText
                moduleId={id}
                field="body"
                value={tx(p.body)}
                multiline
                as="p"
                className={`mt-2 block text-base ${tone.muted}`}
              />
            ) : null}
            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              {hasEmail ? (
                <a href={`mailto:${agency.email}`} className={tile}>
                  <span
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${tone.dark ? "bg-background/10" : "bg-accent/20"}`}
                  >
                    <Mail
                      size={22}
                      strokeWidth={1.5}
                      aria-hidden
                      className={tone.link}
                    />
                  </span>
                  <span>
                    <span className={`block text-sm ${tone.muted}`}>
                      E-mail
                    </span>
                    <span
                      className={`block text-lg font-semibold ${tone.heading}`}
                    >
                      {agency.email}
                    </span>
                  </span>
                </a>
              ) : null}
              {hasPhone ? (
                <a href={`tel:${agency.phone}`} className={tile}>
                  <span
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${tone.dark ? "bg-background/10" : "bg-accent/20"}`}
                  >
                    <Phone
                      size={22}
                      strokeWidth={1.5}
                      aria-hidden
                      className={tone.link}
                    />
                  </span>
                  <span>
                    <span className={`block text-sm ${tone.muted}`}>
                      Telefon
                    </span>
                    <span
                      className={`block text-lg font-semibold ${tone.heading}`}
                    >
                      {agency.phone}
                    </span>
                  </span>
                </a>
              ) : null}
            </div>
            {missing}
          </ModuleFrame>
        );
      }

      return (
        <ModuleFrame style={style}>
          <EditableText
            moduleId={id}
            field="title"
            value={tx(p.title)}
            as="h2"
            className={`block font-heading text-2xl font-semibold ${tone.heading}`}
          />
          {show(p.body) ? (
            <EditableText
              moduleId={id}
              field="body"
              value={tx(p.body)}
              multiline
              as="p"
              className={`mt-2 block text-sm ${tone.muted}`}
            />
          ) : null}
          <dl
            className={`mt-5 flex flex-wrap gap-x-10 gap-y-3 text-sm ${rowAlign}`}
          >
            {hasEmail ? (
              <div>
                <dt className={tone.muted}>E-mail</dt>
                <dd>
                  <a
                    href={`mailto:${agency.email}`}
                    className={`font-medium hover:underline ${tone.link}`}
                  >
                    {agency.email}
                  </a>
                </dd>
              </div>
            ) : null}
            {hasPhone ? (
              <div>
                <dt className={tone.muted}>Telefon</dt>
                <dd>
                  <a
                    href={`tel:${agency.phone}`}
                    className={`font-medium hover:underline ${tone.link}`}
                  >
                    {agency.phone}
                  </a>
                </dd>
              </div>
            ) : null}
            {missing}
          </dl>
        </ModuleFrame>
      );
    }

    default:
      return null;
  }
}
