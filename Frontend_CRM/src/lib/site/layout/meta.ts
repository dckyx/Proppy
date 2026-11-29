/**
 * Stałe układu: limity, strony, typy modułów, etykiety i podpowiedzi rozmiarów.
 */

import { ModuleSize, SiteModuleType, SitePageKey } from "./model";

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
