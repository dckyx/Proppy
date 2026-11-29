/**
 * Typy układu strony publicznej: moduły, style i strony.
 */

import type { LocalizedString } from "@/lib/site/localized";

export type SiteModuleType =
  | "hero"
  | "featured"
  | "text"
  | "image"
  | "stats"
  | "cta"
  | "contact"
  | "team"
  // Moduły strony ofert (działają na danych z wyszukiwarki)
  | "listings"
  | "filters"
  | "map";


export type ModuleBackground = "none" | "soft" | "primary" | "accent" | "dark";
export type ModulePadding = "none" | "sm" | "md" | "lg";
export type ModuleAlign = "left" | "center";
export type ModuleWidth = "narrow" | "normal" | "full";
/**
 * Rozmiar modułu. Każdy typ ma własny wygląd dla każdego rozmiaru
 * (np. oferty: mały = lista, średni = siatka kart, duży = duże karty),
 * a nie tylko przeskalowanie — patrz SIZE_HINTS i renderer.
 */
export type ModuleSize = "small" | "medium" | "large";

export type ModuleStyle = {
  size?: ModuleSize;
  background?: ModuleBackground;
  padding?: ModulePadding;
  align?: ModuleAlign;
  width?: ModuleWidth;
  rounded?: boolean;
  border?: boolean;
};

/** Opcje stylu — używane w inspektorze (etykiety po polsku). */
export const STYLE_OPTIONS = {
  size: [
    { value: "small", label: "Mały" },
    { value: "medium", label: "Średni" },
    { value: "large", label: "Duży" },
  ],
  background: [
    { value: "none", label: "Brak" },
    { value: "soft", label: "Delikatne" },
    { value: "primary", label: "Główny" },
    { value: "dark", label: "Ciemny" },
    { value: "accent", label: "Akcent" },
  ],
  padding: [
    { value: "none", label: "0" },
    { value: "sm", label: "S" },
    { value: "md", label: "M" },
    { value: "lg", label: "L" },
  ],
  align: [
    { value: "left", label: "Do lewej" },
    { value: "center", label: "Wyśrodkuj" },
  ],
  width: [
    { value: "narrow", label: "Wąska" },
    { value: "normal", label: "Normalna" },
    { value: "full", label: "Pełna" },
  ],
} as const;


type SiteModuleBase = {
  id: string;
  type: SiteModuleType;
  enabled?: boolean;
  style?: ModuleStyle;
};

export type HeroModule = SiteModuleBase & {
  type: "hero";
  props: {
    eyebrow?: LocalizedString;
    headline: LocalizedString;
    subline?: LocalizedString;
    ctaPrimaryLabel?: LocalizedString;
    ctaPrimaryHref?: string;
    ctaSecondaryLabel?: LocalizedString;
    ctaSecondaryHref?: string;
  };
};

export type FeaturedModule = SiteModuleBase & {
  type: "featured";
  props: {
    title: LocalizedString;
    subtitle?: LocalizedString;
    limit?: number;
    columns?: number;
  };
};

export type TextModule = SiteModuleBase & {
  type: "text";
  props: {
    title: LocalizedString;
    body: LocalizedString;
  };
};

export type ImageModule = SiteModuleBase & {
  type: "image";
  props: {
    imageUrl: string;
    title: LocalizedString;
    body?: LocalizedString;
    imagePosition?: "left" | "right";
    buttonLabel?: LocalizedString;
    buttonHref?: string;
  };
};

export type StatsItem = { value: LocalizedString; label: LocalizedString };

export type StatsModule = SiteModuleBase & {
  type: "stats";
  props: {
    title?: LocalizedString;
    items: StatsItem[];
  };
};

export type CtaModule = SiteModuleBase & {
  type: "cta";
  props: {
    title: LocalizedString;
    body?: LocalizedString;
    buttonLabel?: LocalizedString;
    buttonHref?: string;
  };
};

export type ContactModule = SiteModuleBase & {
  type: "contact";
  props: {
    title: LocalizedString;
    body?: LocalizedString;
    showEmail?: boolean;
    showPhone?: boolean;
  };
};

/** Wyniki wyszukiwania ofert (lista z filtrów w adresie URL). */
export type ListingsModule = SiteModuleBase & {
  type: "listings";
  props: {
    title: LocalizedString;
    showCount?: boolean;
    columns?: number;
    limit?: number;
    emptyText?: LocalizedString;
  };
};

/** Formularz filtrów (typ, transakcja, miasto, cena). */
export type FiltersModule = SiteModuleBase & {
  type: "filters";
  props: {
    title: LocalizedString;
    description?: LocalizedString;
  };
};

/** Mapa ofert z wyborem obszaru wyszukiwania. */
/** Karty zespołu biura (osoby z konta CRM, bez SUPERUSER). */
export type TeamModule = SiteModuleBase & {
  type: "team";
  props: {
    title: LocalizedString;
    subtitle?: LocalizedString;
    showContacts?: boolean;
  };
};

export type MapModule = SiteModuleBase & {
  type: "map";
  props: {
    openByDefault?: boolean;
  };
};

export type SiteModule =
  | HeroModule
  | FeaturedModule
  | TextModule
  | ImageModule
  | StatsModule
  | CtaModule
  | ContactModule
  | TeamModule
  | ListingsModule
  | FiltersModule
  | MapModule;

/** Klucze edytowalnych stron (karta pojedynczej oferty zostaje „aplikacyjna”). */
export type SitePageKey =
  "home" | "offers" | "about" | "team" | "contact" | "privacy";

export type SitePages = Record<SitePageKey, SiteModule[]>;

export type SiteLayout = {
  pages: SitePages;
  /** Alias wstecznej kompatybilności — to samo co pages.home. */
  homepage?: SiteModule[];
};

/** Limit modułów na jedną stronę — ten sam co w walidacji backendu. */
