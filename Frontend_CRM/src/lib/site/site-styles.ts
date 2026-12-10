/** Pięć gotowych stylów wizytówki biura: kolory, czcionki, zaokrąglenia i charakter układu */
import type { AgencyThemeSettings } from "@/types";

export const SITE_STYLE_IDS = [
  "classic",
  "editorial",
  "minimal",
  "glass",
] as const;

export type SiteStyleId = (typeof SITE_STYLE_IDS)[number];

export const DEFAULT_SITE_STYLE: SiteStyleId = "classic";

type SiteStyle = {
  id: SiteStyleId;
  name: string;
  description: string;
  /** Wartości ustawiane po wybraniu stylu (biuro może je potem zmienić ręcznie) */
  theme: Required<
    Pick<
      AgencyThemeSettings,
      | "primary_color"
      | "secondary_color"
      | "accent_color"
      | "background_color"
      | "text_color"
      | "border_radius"
    >
  > &
    Pick<AgencyThemeSettings, "font_heading" | "font_body">;
};

const SERIF = "'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif";

export const SITE_STYLES: SiteStyle[] = [
  {
    id: "classic",
    name: "Klasyczny",
    description: "Ciepły, zaokrąglony",
    theme: {
      primary_color: "#0c1f1a",
      secondary_color: "#1a3a32",
      accent_color: "#c4a574",
      background_color: "#f7f4ef",
      text_color: "#14201c",
      border_radius: "0.75rem",
      font_heading: null,
      font_body: null,
    },
  },
  {
    id: "editorial",
    name: "Magazyn",
    description: "Gazetowy, z szeryfami",
    theme: {
      primary_color: "#1d1d1c",
      secondary_color: "#4a4743",
      accent_color: "#ab6d4c",
      background_color: "#f8f6f2",
      text_color: "#222120",
      border_radius: "0rem",
      font_heading: SERIF,
      font_body: null,
    },
  },
  {
    id: "minimal",
    name: "Minimalistyczny",
    description: "Jasny i lekki",
    theme: {
      primary_color: "#191d21",
      secondary_color: "#4a525b",
      accent_color: "#628275",
      background_color: "#fbfbfa",
      text_color: "#2b3138",
      border_radius: "0.375rem",
      font_heading: null,
      font_body: null,
    },
  },
  {
    id: "glass",
    name: "Szklany",
    description: "Przezroczyste panele",
    theme: {
      primary_color: "#161d21",
      secondary_color: "#52656d",
      accent_color: "#60827a",
      background_color: "#eef1f1",
      text_color: "#26323a",
      border_radius: "1.25rem",
      font_heading: null,
      font_body: null,
    },
  },
];

export function isSiteStyleId(v: unknown): v is SiteStyleId {
  return typeof v === "string" && (SITE_STYLE_IDS as readonly string[]).includes(v);
}

/** Nieznana albo pusta wartość oznacza styl klasyczny */
export function resolveSiteStyle(v: unknown): SiteStyleId {
  return isSiteStyleId(v) ? v : DEFAULT_SITE_STYLE;
}
