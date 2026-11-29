/**
 * Render modułów stron publicznych.
 *
 * Ten sam kod renderuje stronę dla odwiedzających (SSR) i podgląd w edytorze
 * (wtedy `editing` = true, a teksty są edytowalne przez EditableText).
 *
 * Każdy moduł ma rozmiar (Mały / Średni / Duży) i dla każdego rozmiaru
 * własny układ: opis w SIZE_HINTS (lib/site-layout). Widoki poszczególnych
 * modułów są w katalogu modules/.
 */
import { Reveal } from "@/components/site/layout/Reveal";
import type { AgencyPublicProfile } from "@/types";
import { translate, DEFAULT_LOCALE, type Locale } from "@/lib/i18n";
import { resolveLocalized } from "@/lib/site/localized";
import { resolveStyle, type SiteModule } from "@/lib/site/layout";
import {
  TextModule,
  ImageModule,
  StatsModule,
  CtaModule,
} from "./ContentModules";
import { HeroModule } from "./HeroModule";
import {
  FeaturedModule,
  ListingsModule,
  FiltersModule,
  MapModule,
} from "./OfferModules";
import { TeamModule, ContactModule } from "./PeopleModules";
import type { ListingData, ModuleCtx } from "./module-ctx";
import { HEADING_SIZE, toneFor } from "./module-ui";

export type { ListingData };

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

type ModuleViewProps = ListingData & {
  module: SiteModule;
  agency: AgencyPublicProfile;
  locale?: Locale;
  /** Tryb edytora: puste pola są widoczne jako miejsca do wpisania tekstu. */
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
  const tx = (value: unknown) => resolveLocalized(value, locale);
  const style = resolveStyle(module);
  const center = style.align === "center";
  const base = {
    agency,
    properties,
    mapProperties,
    filtersKey,
    mapArea,
    initialFilters,
    team,
    locale,
    editing,
    t,
    tx,
    style,
    size: style.size,
    tone: toneFor(style.background),
    center,
    rowAlign: center ? "justify-center" : "",
    blockAlign: center ? "mx-auto" : "",
    heading: HEADING_SIZE[style.size],
    id: module.id,
    show: (v: unknown) => editing || !!tx(v).trim(),
  };
  // Każdy typ modułu ma własny widok; ctx zawęża `module` do jego typu.
  const ctx = <K extends SiteModule["type"]>(
    m: Extract<SiteModule, { type: K }>,
  ) => ({ ...base, module: m }) as ModuleCtx<K>;

  switch (module.type) {
    case "hero":
      return HeroModule(ctx(module));
    case "featured":
      return FeaturedModule(ctx(module));
    case "listings":
      return ListingsModule(ctx(module));
    case "filters":
      return FiltersModule(ctx(module));
    case "map":
      return MapModule(ctx(module));
    case "text":
      return TextModule(ctx(module));
    case "image":
      return ImageModule(ctx(module));
    case "stats":
      return StatsModule(ctx(module));
    case "cta":
      return CtaModule(ctx(module));
    case "team":
      return TeamModule(ctx(module));
    case "contact":
      return ContactModule(ctx(module));
    default:
      return null;
  }
}
