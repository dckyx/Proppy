/**
 * Układ strony publicznej biura — moduły per strona.
 *
 * Układ jest zapisywany w Agency.site_layout (JSON) jako:
 *   { pages: { home: SiteModule[], about: ..., contact: ..., privacy: ... } }
 *
 * Stary format { homepage: [...] } jest nadal wczytywany (migracja w
 * normalizeSiteLayout). Każdy moduł ma typ, treść (props) i styl (style).
 */

import { L, toLocalized, type LocalizedString } from "@/lib/localized";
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

/* ------------------------------------------------------------------ */
/* Styl modułu (wspólny dla wszystkich typów)                          */
/* ------------------------------------------------------------------ */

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

/* ------------------------------------------------------------------ */
/* Typy modułów                                                        */
/* ------------------------------------------------------------------ */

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
export const MAX_MODULES = 30;
export const MAX_STATS_ITEMS = 6;

export const SITE_PAGE_KEYS: SitePageKey[] = [
  "home",
  "offers",
  "about",
  "team",
  "contact",
  "privacy",
];

export const SITE_PAGE_META: Record<
  SitePageKey,
  { label: string; path: string; description: string }
> = {
  home: {
    label: "Strona główna",
    path: "/",
    description: "Pierwsza strona biura",
  },
  offers: {
    label: "Oferty",
    path: "/oferty",
    description: "Wyszukiwarka i lista ofert",
  },
  about: {
    label: "O nas",
    path: "/o-nas",
    description: "Informacje o biurze",
  },
  team: {
    label: "Nasz zespół",
    path: "/zespol",
    description: "Osoby z biura",
  },
  contact: {
    label: "Kontakt",
    path: "/kontakt",
    description: "Dane kontaktowe",
  },
  privacy: {
    label: "Prywatność",
    path: "/prywatnosc",
    description: "Polityka prywatności",
  },
};

/** Ścieżka publiczna → klucz strony edytora (null = nieedytowalna). */
export function pageKeyFromPath(pathname: string): SitePageKey | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (path === "/" || path === "") return "home";
  if (path === "/oferty") return "offers";
  if (path === "/o-nas") return "about";
  if (path === "/zespol") return "team";
  if (path === "/kontakt") return "contact";
  if (path === "/prywatnosc") return "privacy";
  return null;
}

export function previewUrlForPage(page: SitePageKey): string {
  const path = SITE_PAGE_META[page].path;
  return path === "/" ? "/?edit=1" : `${path}?edit=1`;
}

export const MODULE_TYPES: SiteModuleType[] = [
  "hero",
  "featured",
  "text",
  "image",
  "stats",
  "cta",
  "contact",
  "team",
  "listings",
  "filters",
  "map",
];

/** Moduły ogólne — dostępne na każdej stronie treściowej. */
const CONTENT_MODULES: SiteModuleType[] = [
  "hero",
  "featured",
  "text",
  "image",
  "stats",
  "cta",
  "contact",
  "team",
];

/**
 * Jakie moduły można dodać na danej stronie. Strona ofert ma własny
 * zestaw (wyszukiwarka, mapa, wyniki) + kilka ogólnych do opisu.
 */
export const PAGE_MODULE_TYPES: Record<SitePageKey, SiteModuleType[]> = {
  home: CONTENT_MODULES,
  offers: [
    "listings",
    "filters",
    "map",
    "hero",
    "text",
    "image",
    "stats",
    "cta",
  ],
  about: CONTENT_MODULES,
  team: CONTENT_MODULES,
  contact: CONTENT_MODULES,
  privacy: CONTENT_MODULES,
};

export function isModuleAllowed(page: SitePageKey, type: SiteModuleType) {
  return PAGE_MODULE_TYPES[page].includes(type);
}

export const MODULE_LABELS: Record<SiteModuleType, string> = {
  hero: "Hero (nagłówek)",
  featured: "Wyróżnione oferty",
  text: "Tekst / O nas",
  image: "Zdjęcie z opisem",
  stats: "Liczby / statystyki",
  cta: "Wezwanie do działania",
  contact: "Kontakt",
  team: "Zespół",
  listings: "Wyniki wyszukiwania",
  filters: "Filtry ofert",
  map: "Mapa ofert",
};

export const MODULE_DESCRIPTIONS: Record<SiteModuleType, string> = {
  hero: "Duży baner otwierający stronę",
  featured: "Siatka najnowszych ofert",
  text: "Akapit tekstu z tytułem",
  image: "Zdjęcie obok tekstu",
  stats: "Kilka liczb w rzędzie",
  cta: "Zachęta + przycisk",
  contact: "E-mail i telefon biura",
  team: "Zdjęcia, stanowiska i kontakt do agentów",
  listings: "Oferty pasujące do filtrów",
  filters: "Typ, transakcja, miasto, cena",
  map: "Wyszukiwanie po obszarze",
};

/**
 * Opis wyglądu każdego rozmiaru dla danego typu — pokazywany w inspektorze,
 * żeby użytkownik wiedział, co zmieni przełącznik Mały / Średni / Duży.
 */
export const SIZE_HINTS: Record<SiteModuleType, Record<ModuleSize, string>> = {
  hero: {
    small: "Niski pasek z nagłówkiem i przyciskami w jednym rzędzie",
    medium: "Klasyczny baner",
    large: "Pełnoekranowy baner z dużym nagłówkiem",
  },
  featured: {
    small: "Kompaktowa lista: miniatura + dane",
    medium: "Siatka kart",
    large: "Duże karty z opisem, 2 w rzędzie",
  },
  listings: {
    small: "Kompaktowa lista: miniatura + dane",
    medium: "Siatka kart",
    large: "Duże karty z opisem, 2 w rzędzie",
  },
  text: {
    small: "Drobny tekst, np. przypis",
    medium: "Zwykły akapit",
    large: "Duży tekst wprowadzający",
  },
  image: {
    small: "Mała miniatura obok tekstu",
    medium: "Zdjęcie i tekst po połowie",
    large: "Szerokie zdjęcie nad tekstem",
  },
  stats: {
    small: "Liczby w jednym wąskim pasku",
    medium: "Siatka liczb",
    large: "Bardzo duże liczby",
  },
  cta: {
    small: "Pasek: tekst i przycisk w jednym rzędzie",
    medium: "Blok z tytułem i przyciskiem",
    large: "Duży wyśrodkowany baner",
  },
  contact: {
    small: "Jedna linia z danymi",
    medium: "Tytuł, opis i dane",
    large: "Duże kafelki e-mail / telefon",
  },
  team: {
    small: "Kompaktowa lista: awatar, imię, stanowisko",
    medium: "Siatka kart ze zdjęciem i kontaktem",
    large: "Duże karty, 2 w rzędzie",
  },
  filters: {
    small: "Jeden rząd pól bez nagłówka",
    medium: "Formularz z nagłówkiem",
    large: "Przestronny formularz, większe pola",
  },
  map: {
    small: "Niska mapa",
    medium: "Standardowa mapa",
    large: "Wysoka mapa",
  },
};

/* ------------------------------------------------------------------ */
/* Pola treści — opis formularza w inspektorze (data-driven)           */
/* ------------------------------------------------------------------ */

export type FieldKind =
  "text" | "textarea" | "url" | "number" | "checkbox" | "select";

export type ModuleField = {
  key: string;
  label: string;
  kind: FieldKind;
  /** Pole tekstowe z wersją PL i EN w edytorze. */
  localized?: boolean;
  min?: number;
  max?: number;
  options?: { value: string; label: string }[];
};

export const MODULE_FIELDS: Record<SiteModuleType, ModuleField[]> = {
  hero: [
    {
      key: "eyebrow",
      label: "Nadtytuł (puste = nazwa biura)",
      kind: "text",
      localized: true,
    },
    { key: "headline", label: "Nagłówek", kind: "text", localized: true },
    { key: "subline", label: "Podtytuł", kind: "textarea", localized: true },
    {
      key: "ctaPrimaryLabel",
      label: "Przycisk główny (tekst)",
      kind: "text",
      localized: true,
    },
    { key: "ctaPrimaryHref", label: "Przycisk główny (link)", kind: "url" },
    {
      key: "ctaSecondaryLabel",
      label: "Przycisk drugi (tekst)",
      kind: "text",
      localized: true,
    },
    { key: "ctaSecondaryHref", label: "Przycisk drugi (link)", kind: "url" },
  ],
  featured: [
    { key: "title", label: "Tytuł", kind: "text", localized: true },
    { key: "subtitle", label: "Podtytuł", kind: "text", localized: true },
    { key: "limit", label: "Liczba ofert", kind: "number", min: 1, max: 12 },
    {
      key: "columns",
      label: "Kolumny",
      kind: "select",
      options: [
        { value: "2", label: "2 kolumny" },
        { value: "3", label: "3 kolumny" },
        { value: "4", label: "4 kolumny" },
      ],
    },
  ],
  text: [
    { key: "title", label: "Tytuł", kind: "text", localized: true },
    { key: "body", label: "Treść", kind: "textarea", localized: true },
  ],
  image: [
    { key: "imageUrl", label: "Adres zdjęcia (URL)", kind: "url" },
    { key: "title", label: "Tytuł", kind: "text", localized: true },
    { key: "body", label: "Opis", kind: "textarea", localized: true },
    {
      key: "imagePosition",
      label: "Położenie zdjęcia",
      kind: "select",
      options: [
        { value: "left", label: "Po lewej" },
        { value: "right", label: "Po prawej" },
      ],
    },
    {
      key: "buttonLabel",
      label: "Przycisk (tekst)",
      kind: "text",
      localized: true,
    },
    { key: "buttonHref", label: "Przycisk (link)", kind: "url" },
  ],
  stats: [
    {
      key: "title",
      label: "Tytuł (opcjonalnie)",
      kind: "text",
      localized: true,
    },
  ],
  cta: [
    { key: "title", label: "Tytuł", kind: "text", localized: true },
    { key: "body", label: "Opis", kind: "textarea", localized: true },
    {
      key: "buttonLabel",
      label: "Przycisk (tekst)",
      kind: "text",
      localized: true,
    },
    { key: "buttonHref", label: "Przycisk (link)", kind: "url" },
  ],
  contact: [
    { key: "title", label: "Tytuł", kind: "text", localized: true },
    { key: "body", label: "Opis", kind: "textarea", localized: true },
    { key: "showEmail", label: "Pokaż e-mail biura", kind: "checkbox" },
    { key: "showPhone", label: "Pokaż telefon biura", kind: "checkbox" },
  ],
  team: [
    { key: "title", label: "Tytuł", kind: "text", localized: true },
    { key: "subtitle", label: "Podtytuł", kind: "text", localized: true },
    { key: "showContacts", label: "Pokaż telefon i e-mail", kind: "checkbox" },
  ],
  listings: [
    { key: "title", label: "Tytuł", kind: "text", localized: true },
    { key: "showCount", label: "Pokaż liczbę wyników", kind: "checkbox" },
    {
      key: "columns",
      label: "Kolumny (rozmiar średni)",
      kind: "select",
      options: [
        { value: "2", label: "2 kolumny" },
        { value: "3", label: "3 kolumny" },
        { value: "4", label: "4 kolumny" },
      ],
    },
    {
      key: "limit",
      label: "Maks. liczba ofert",
      kind: "number",
      min: 1,
      max: 60,
    },
    {
      key: "emptyText",
      label: "Tekst przy braku wyników",
      kind: "textarea",
      localized: true,
    },
  ],
  filters: [
    { key: "title", label: "Tytuł", kind: "text", localized: true },
    { key: "description", label: "Opis", kind: "textarea", localized: true },
  ],
  map: [
    { key: "openByDefault", label: "Mapa otwarta od razu", kind: "checkbox" },
  ],
};

/* ------------------------------------------------------------------ */
/* Domyślne wartości                                                   */
/* ------------------------------------------------------------------ */

/** Domyślny styl zależny od typu — hero na kolorze głównym itd. */
function defaultStyleFor(type: SiteModuleType): Required<ModuleStyle> {
  const base: Required<ModuleStyle> = {
    size: "medium",
    background: "none",
    padding: "none",
    align: "left",
    width: "normal",
    rounded: true,
    border: false,
  };
  switch (type) {
    case "hero":
      return { ...base, background: "primary", padding: "lg" };
    case "cta":
      return { ...base, background: "soft", padding: "md", border: true };
    case "contact":
      return { ...base, padding: "md", border: true };
    case "stats":
      return { ...base, background: "soft", padding: "md", align: "center" };
    case "text":
      return { ...base, width: "narrow" };
    default:
      return base;
  }
}

/** Styl modułu uzupełniony domyślnymi wartościami. */
export function resolveStyle(mod: SiteModule): Required<ModuleStyle> {
  return { ...defaultStyleFor(mod.type), ...(mod.style ?? {}) };
}

function newModuleId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createModule(type: SiteModuleType): SiteModule {
  const id = newModuleId();
  const style = defaultStyleFor(type);
  switch (type) {
    case "hero":
      return {
        id,
        type,
        enabled: true,
        style,
        props: {
          eyebrow: L(""),
          headline: L("Oferty nieruchomości", "Property listings"),
          subline: L(
            "Aktualne oferty sprzedaży i wynajmu: mieszkania, domy i działki.",
            "Current sale and rental listings: apartments, houses and plots.",
          ),
          ctaPrimaryLabel: L("Przeglądaj oferty", "Browse listings"),
          ctaPrimaryHref: "/oferty",
          ctaSecondaryLabel: L("Kontakt", "Contact"),
          ctaSecondaryHref: "/kontakt",
        },
      };
    case "featured":
      return {
        id,
        type,
        enabled: true,
        style,
        props: {
          title: L("Wyróżnione oferty", "Featured listings"),
          subtitle: L(
            "Najnowsze oferty biura",
            "Latest listings from the agency",
          ),
          limit: 3,
          columns: 3,
        },
      };
    case "text":
      return {
        id,
        type,
        enabled: true,
        style,
        props: {
          title: L("O naszym biurze", "About our agency"),
          body: L(
            "Pośredniczymy w sprzedaży i wynajmie nieruchomości.",
            "We handle the sale and rental of properties.",
          ),
        },
      };
    case "image":
      return {
        id,
        type,
        enabled: true,
        style,
        props: {
          imageUrl: "",
          title: L("Zespół", "Team"),
          body: L(
            "Agenci pracujący na lokalnym rynku.",
            "Agents working on the local market.",
          ),
          imagePosition: "left",
          buttonLabel: L(""),
          buttonHref: "/o-nas",
        },
      };
    case "stats":
      return {
        id,
        type,
        enabled: true,
        style,
        props: {
          title: L(""),
          items: [
            {
              value: L("12+"),
              label: L("lat na rynku", "years on the market"),
            },
            {
              value: L("350"),
              label: L("sprzedanych nieruchomości", "properties sold"),
            },
            {
              value: L("98%"),
              label: L("zadowolonych klientów", "satisfied clients"),
            },
          ],
        },
      };
    case "cta":
      return {
        id,
        type,
        enabled: true,
        style,
        props: {
          title: L("Sprzedajesz lub wynajmujesz?", "Selling or renting?"),
          body: L(
            "Napisz do biura, a wrócimy z odpowiedzią.",
            "Write to the agency and we will get back to you.",
          ),
          buttonLabel: L("Formularz kontaktowy", "Contact form"),
          buttonHref: "/kontakt",
        },
      };
    case "contact":
      return {
        id,
        type,
        enabled: true,
        style,
        props: {
          title: L("Dane kontaktowe", "Contact details"),
          body: L("Odpowiadamy w dni robocze.", "We reply on business days."),
          showEmail: true,
          showPhone: true,
        },
      };
    case "listings":
      return {
        id,
        type,
        enabled: true,
        style,
        props: {
          title: L("Oferty", "Listings"),
          showCount: true,
          columns: 3,
          limit: 24,
          emptyText: L(
            "Nie znaleziono ofert. Zmień filtry lub wyczyść wyszukiwanie.",
            "No listings found. Change filters or clear the search.",
          ),
        },
      };
    case "filters":
      return {
        id,
        type,
        enabled: true,
        style,
        props: {
          title: L("Wyszukiwanie", "Search"),
          description: L(
            "Filtruj oferty po typie, mieście i cenie. Zamiast miasta możesz wskazać obszar na mapie.",
            "Filter listings by type, city and price. You can pick an area on the map instead of the city.",
          ),
        },
      };
    case "team":
      return {
        id,
        type,
        enabled: true,
        style,
        props: {
          title: L("Nasz zespół", "Our team"),
          subtitle: L(
            "Poznaj osoby, które zajmą się Twoją nieruchomością.",
            "Meet the people who will take care of your property.",
          ),
          showContacts: true,
        },
      };
    case "map":
      return {
        id,
        type,
        enabled: true,
        style,
        props: { openByDefault: false },
      };
  }
}

/** Domyślna strona ofert = dotychczasowy układ (mapa, filtry, wyniki). */
function defaultOffersModules(): SiteModule[] {
  return [
    createModule("map"),
    createModule("filters"),
    createModule("listings"),
  ];
}

/** Domyślny układ = dotychczasowa strona główna. */
function defaultHomepageModules(agencyName?: string): SiteModule[] {
  const hero = createModule("hero") as HeroModule;
  hero.props.eyebrow = L(agencyName || "");
  return [hero, createModule("featured"), createModule("cta")];
}

function defaultAboutModules(agencyName?: string): SiteModule[] {
  const name = agencyName || "Nasze biuro";
  const text = createModule("text") as TextModule;
  text.props.title = L("O nas", "About us");
  text.props.body = L(
    `${name} to biuro nieruchomości.\n\n` +
      "Zajmujemy się sprzedażą i wynajmem mieszkań, domów oraz działek.\n\n" +
      "Na stronie są aktualne oferty biura. Jeśli szukasz czegoś konkretnego, napisz lub zadzwoń.",
    `${name} is a real estate agency.\n\n` +
      "We handle the sale and rental of apartments, houses and plots.\n\n" +
      "The agency's current listings are on this site. If you are looking for something specific, write or call.",
  );
  return [text, createModule("contact")];
}

function defaultContactModules(): SiteModule[] {
  const contact = createModule("contact") as ContactModule;
  contact.props.title = L("Kontakt", "Contact");
  contact.props.body = L(
    "Napisz lub zadzwoń. Odpowiadamy w dni robocze.",
    "Write or call. We reply on business days.",
  );
  contact.style = {
    ...defaultStyleFor("contact"),
    width: "narrow",
    align: "center",
    padding: "lg",
  };
  return [contact];
}

function defaultPrivacyModules(agencyName?: string): SiteModule[] {
  const name = agencyName || "Biuro";
  const text = createModule("text") as TextModule;
  text.props.title = L("Polityka prywatności", "Privacy policy");
  text.props.body = L(
    `Administratorem danych jest ${name}.\n\n` +
      "Dane z formularza kontaktowego / leadu (imię, e-mail, telefon, wiadomość) " +
      "są przetwarzane w celu odpowiedzi na zapytanie i prowadzenia procesu sprzedaży lub wynajmu.\n\n" +
      "Masz prawo dostępu do swoich danych, ich sprostowania, usunięcia lub ograniczenia przetwarzania. " +
      "W sprawach związanych z ochroną danych skontaktuj się z biurem.",
    `The data controller is ${name}.\n\n` +
      "Data from the contact / lead form (name, email, phone, message) " +
      "is processed to respond to your enquiry and to run the sale or rental process.\n\n" +
      "You have the right to access, rectify, erase or restrict processing of your data. " +
      "For privacy matters, please contact the agency.",
  );
  return [text];
}

export function defaultSitePages(agencyName?: string): SitePages {
  return {
    home: defaultHomepageModules(agencyName),
    offers: defaultOffersModules(),
    about: defaultAboutModules(agencyName),
    team: [createModule("team")],
    contact: defaultContactModules(),
    privacy: defaultPrivacyModules(agencyName),
  };
}

/** Migracja pól tekstowych do { pl, en }. */
function localizeModuleProps(
  type: SiteModuleType,
  props: Record<string, unknown>,
): Record<string, unknown> {
  const next = { ...props };
  for (const field of MODULE_FIELDS[type]) {
    if (!field.localized) continue;
    if (field.key in next) next[field.key] = toLocalized(next[field.key]);
  }
  if (type === "stats" && Array.isArray(next.items)) {
    next.items = next.items.map((item) => {
      if (!item || typeof item !== "object") {
        return { value: L(""), label: L("") };
      }
      const row = item as Record<string, unknown>;
      return {
        value: toLocalized(row.value),
        label: toLocalized(row.label),
      };
    });
  }
  return next;
}

/** Oczyszczenie listy modułów z surowego JSON. */
function normalizeModuleList(raw: unknown): SiteModule[] {
  if (!Array.isArray(raw)) return [];
  const modules: SiteModule[] = [];
  for (const item of raw.slice(0, MAX_MODULES)) {
    if (!item || typeof item !== "object") continue;
    const m = item as SiteModule;
    if (typeof m.id !== "string" || !MODULE_TYPES.includes(m.type)) continue;
    const defaults = createModule(m.type);
    const merged = {
      ...defaults.props,
      ...((m.props as object) ?? {}),
    } as Record<string, unknown>;
    modules.push({
      ...m,
      enabled: m.enabled !== false,
      style: { ...(m.style && typeof m.style === "object" ? m.style : {}) },
      props: localizeModuleProps(m.type, merged),
    } as SiteModule);
  }
  return modules;
}

/**
 * Bezpieczne wczytanie układu z API — uzupełnia brakujące strony
 * i migruje stary format { homepage: [...] }.
 */
export function normalizeSiteLayout(
  raw: unknown,
  agencyName?: string,
): SiteLayout {
  const defaults = defaultSitePages(agencyName);
  if (!raw || typeof raw !== "object") {
    return { pages: defaults, homepage: defaults.home };
  }

  const obj = raw as {
    pages?: Partial<Record<SitePageKey, unknown>>;
    homepage?: unknown;
  };

  const pages = { ...defaults };

  // Nowy format: pages.{home,about,...} — pusta lista = celowo pusta strona.
  if (obj.pages && typeof obj.pages === "object") {
    for (const key of SITE_PAGE_KEYS) {
      if (key in obj.pages) {
        pages[key] = normalizeModuleList(obj.pages[key]).filter((m) =>
          isModuleAllowed(key, m.type),
        );
      }
    }
  }

  // Stary format: homepage na korzeniu (nadpisuje pages.home, gdy jest niepusty).
  const legacyHome = normalizeModuleList(obj.homepage).filter((m) =>
    isModuleAllowed("home", m.type),
  );
  if (legacyHome.length) pages.home = legacyHome;

  return { pages, homepage: pages.home };
}

/** Serializacja do API — zawsze pełny obiekt pages (+ alias homepage). */
export function serializeSiteLayout(pages: SitePages): SiteLayout {
  return { pages, homepage: pages.home };
}

/* ------------------------------------------------------------------ */
/* Operacje na liście modułów — czyste funkcje (łatwe do testowania    */
/* i potrzebne do historii cofnij/ponów).                              */
/* ------------------------------------------------------------------ */

export function insertModule(
  modules: SiteModule[],
  mod: SiteModule,
  index: number,
): SiteModule[] {
  if (modules.length >= MAX_MODULES) return modules;
  const at = Math.max(0, Math.min(index, modules.length));
  return [...modules.slice(0, at), mod, ...modules.slice(at)];
}

/**
 * Przeniesienie modułu na pozycję `toIndex`, gdzie toIndex to indeks
 * "szczeliny" w ORYGINALNEJ liście (0 = przed pierwszym, n = na końcu).
 */
export function moveModuleToSlot(
  modules: SiteModule[],
  id: string,
  toIndex: number,
): SiteModule[] {
  const from = modules.findIndex((m) => m.id === id);
  if (from < 0) return modules;
  let to = Math.max(0, Math.min(toIndex, modules.length));
  if (from < to) to -= 1;
  if (from === to) return modules;
  const next = [...modules];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function moveModuleBy(
  modules: SiteModule[],
  id: string,
  delta: number,
): SiteModule[] {
  const from = modules.findIndex((m) => m.id === id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= modules.length) return modules;
  const next = [...modules];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function duplicateModule(
  modules: SiteModule[],
  id: string,
): { modules: SiteModule[]; newId: string | null } {
  const index = modules.findIndex((m) => m.id === id);
  if (index < 0 || modules.length >= MAX_MODULES) {
    return { modules, newId: null };
  }
  // structuredClone — głęboka kopia (np. tablica items w statystykach).
  const copy = structuredClone(modules[index]);
  copy.id = newModuleId();
  return { modules: insertModule(modules, copy, index + 1), newId: copy.id };
}

export function removeModule(modules: SiteModule[], id: string): SiteModule[] {
  return modules.filter((m) => m.id !== id);
}

export function toggleModule(modules: SiteModule[], id: string): SiteModule[] {
  return modules.map((m) =>
    m.id === id ? { ...m, enabled: m.enabled === false } : m,
  );
}

export function updateModuleStyle(
  modules: SiteModule[],
  id: string,
  patch: Partial<ModuleStyle>,
): SiteModule[] {
  return modules.map((m) =>
    m.id === id ? { ...m, style: { ...(m.style ?? {}), ...patch } } : m,
  );
}

/**
 * Ustawienie pola treści. Obsługuje proste ścieżki typu "items.1.value"
 * (edycja pojedynczej statystyki z podglądu).
 */
export function updateModuleProp(
  modules: SiteModule[],
  id: string,
  path: string,
  value: unknown,
): SiteModule[] {
  return modules.map((m) => {
    if (m.id !== id) return m;
    const props = structuredClone(m.props) as Record<string, unknown>;
    const parts = path.split(".");
    let target: Record<string, unknown> | unknown[] = props;
    for (let i = 0; i < parts.length - 1; i++) {
      const key = parts[i];
      const cur = target as Record<string, unknown>;
      const next = cur[key];
      if (!next || typeof next !== "object") {
        cur[key] = Number.isFinite(Number(parts[i + 1])) ? [] : {};
      }
      target = cur[key] as Record<string, unknown>;
    }
    (target as Record<string, unknown>)[parts[parts.length - 1]] = value;
    return { ...m, props } as SiteModule;
  });
}
