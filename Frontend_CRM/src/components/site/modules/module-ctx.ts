/**
 * Wspólny kontekst renderowania modułu: dane, język i wyliczone style.
 */
import type { TeamMember } from "@/lib/site/tenant";
import type { AgencyPublicProfile, PropertyListItem } from "@/types";
import type { Locale } from "@/lib/i18n";
import type { OffersMapArea } from "@/lib/site/offers-map-area";
import type { PropertyFilters } from "@/lib/site/property-ui";
import type { ModuleStyle, SiteModule } from "@/lib/site/layout";
import type { Tone } from "./module-ui";

/** Dane strony ofert: wyniki z filtrów i punkty na mapę. */
export type ListingData = {
  /** Oferty pasujące do filtrów (lista wyników). */
  properties: PropertyListItem[];
  /** Pełny katalog: filtrowanie na żywo po stronie klienta. */
  mapProperties?: PropertyListItem[];
  /** Klucz z query: reset formularza filtrów przy zmianie adresu. */
  filtersKey?: string;
  /** Obszar mapy z URL (SSR): hydracja listy bez przeładowania. */
  mapArea?: OffersMapArea | null;
  /** Filtry z URL (bez geo): seed store klienta. */
  initialFilters?: PropertyFilters;
  /** Zespół biura (moduł „Zespół”). */
  team?: TeamMember[];
};

export type ModuleCtx<K extends SiteModule["type"]> = Required<
  Pick<ListingData, "properties" | "initialFilters" | "team">
> &
  Pick<ListingData, "mapProperties" | "filtersKey" | "mapArea"> & {
    module: Extract<SiteModule, { type: K }>;
    agency: AgencyPublicProfile;
    locale: Locale;
    editing: boolean;
    t: (key: string, vars?: Record<string, string | number>) => string;
    /** Tekst modułu w bieżącym języku (PL/EN z props). */
    tx: (value: unknown) => string;
    style: Required<ModuleStyle>;
    size: Required<ModuleStyle>["size"];
    tone: Tone;
    center: boolean;
    rowAlign: string;
    blockAlign: string;
    heading: string;
    id: string;
    /** Pole opcjonalne pokazujemy, gdy ma treść albo gdy edytujemy stronę. */
    show: (v: unknown) => boolean;
  };
