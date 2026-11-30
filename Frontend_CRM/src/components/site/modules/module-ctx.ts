/** Wspólne dane do rysowania modułu: dane, język i wyliczone style */
import type { TeamMember } from "@/lib/site/tenant";
import type { AgencyPublicProfile, PropertyListItem } from "@/types";
import type { Locale } from "@/lib/i18n";
import type { OffersMapArea } from "@/lib/site/offers-map-area";
import type { PropertyFilters } from "@/lib/site/property-ui";
import type { ModuleStyle, SiteModule } from "@/lib/site/layout";
import type { Tone } from "./module-ui";

/** Dane strony ofert: wyniki z filtrów i punkty na mapie */
export type ListingData = {
  properties: PropertyListItem[];
  mapProperties?: PropertyListItem[];
  filtersKey?: string;
  mapArea?: OffersMapArea | null;
  initialFilters?: PropertyFilters;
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
    tx: (value: unknown) => string;
    style: Required<ModuleStyle>;
    size: Required<ModuleStyle>["size"];
    tone: Tone;
    center: boolean;
    rowAlign: string;
    blockAlign: string;
    heading: string;
    id: string;
    show: (v: unknown) => boolean;
  };
