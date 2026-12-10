/** Gotowe motywy strony biura oraz zestawy czcionek i zaokrągleń */
import type { AgencyThemeSettings } from "@/types";

type ThemePreset = {
  id: string;
  name: string;
  colors: Required<
    Pick<
      AgencyThemeSettings,
      | "primary_color"
      | "secondary_color"
      | "accent_color"
      | "background_color"
      | "text_color"
    >
  >;
};

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: "classic",
    name: "Klasyczny",
    colors: {
      primary_color: "#0c1f1a",
      secondary_color: "#1a3a32",
      accent_color: "#c4a574",
      background_color: "#f7f4ef",
      text_color: "#14201c",
    },
  },
  {
    id: "gray",
    name: "Szary",
    colors: {
      primary_color: "#1a1a1a",
      secondary_color: "#4d4d4d",
      accent_color: "#7c7c7c",
      background_color: "#f4f4f4",
      text_color: "#1c1c1c",
    },
  },
  {
    id: "sea",
    name: "Morski",
    colors: {
      primary_color: "#141e27",
      secondary_color: "#3d5568",
      accent_color: "#5d8090",
      background_color: "#f3f5f6",
      text_color: "#1d2a35",
    },
  },
  {
    id: "forest",
    name: "Leśny",
    colors: {
      primary_color: "#171f19",
      secondary_color: "#44574a",
      accent_color: "#728258",
      background_color: "#f4f5f1",
      text_color: "#222b25",
    },
  },
  {
    id: "terracotta",
    name: "Terakota",
    colors: {
      primary_color: "#231b18",
      secondary_color: "#6a5448",
      accent_color: "#99735a",
      background_color: "#f7f4f1",
      text_color: "#2b2420",
    },
  },
  {
    id: "graphite",
    name: "Grafit",
    colors: {
      primary_color: "#1b1c1f",
      secondary_color: "#44484d",
      accent_color: "#877a60",
      background_color: "#f5f5f4",
      text_color: "#1f2123",
    },
  },
  {
    id: "lavender",
    name: "Lawenda",
    colors: {
      primary_color: "#1e1c25",
      secondary_color: "#585068",
      accent_color: "#84759a",
      background_color: "#f6f5f8",
      text_color: "#272433",
    },
  },
  {
    id: "sand",
    name: "Piaskowy",
    colors: {
      primary_color: "#1e1d1a",
      secondary_color: "#5f5a50",
      accent_color: "#857b64",
      background_color: "#f6f4ef",
      text_color: "#25231f",
    },
  },
];

type FontPair = {
  id: string;
  name: string;
  heading: string | null;
  body: string | null;
};

/** null oznacza domyślną czcionkę aplikacji (Geist) */
export const FONT_PAIRS: FontPair[] = [
  { id: "modern", name: "Nowoczesny", heading: null, body: null },
  {
    id: "elegant",
    name: "Elegancki",
    heading: "Georgia, 'Times New Roman', serif",
    body: null,
  },
  {
    id: "serif",
    name: "Szeryfowy",
    heading: "'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif",
    body: "'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif",
  },
  {
    id: "humanist",
    name: "Humanistyczny",
    heading: "'Gill Sans', 'Trebuchet MS', 'Segoe UI', sans-serif",
    body: "'Gill Sans', 'Trebuchet MS', 'Segoe UI', sans-serif",
  },
  {
    id: "mono",
    name: "Techniczny",
    heading: "ui-monospace, 'SFMono-Regular', Menlo, monospace",
    body: null,
  },
];

export const RADIUS_OPTIONS = [
  { value: "0rem", label: "Ostre" },
  { value: "0.375rem", label: "Małe" },
  { value: "0.75rem", label: "Średnie" },
  { value: "1.25rem", label: "Duże" },
];

export const COLOR_FIELDS: {
  key: keyof ThemePreset["colors"];
  label: string;
}[] = [
  { key: "primary_color", label: "Główny" },
  { key: "secondary_color", label: "Drugi" },
  { key: "accent_color", label: "Akcent" },
  { key: "background_color", label: "Tło" },
  { key: "text_color", label: "Tekst" },
];

/** Który gotowy motyw pasuje do aktualnych kolorów */
export function matchPreset(theme: AgencyThemeSettings): string | null {
  const found = THEME_PRESETS.find((p) =>
    COLOR_FIELDS.every(
      ({ key }) =>
        (theme[key] || "").toLowerCase() === p.colors[key].toLowerCase(),
    ),
  );
  return found?.id ?? null;
}

export function matchFontPair(theme: AgencyThemeSettings): string | null {
  const found = FONT_PAIRS.find(
    (f) =>
      (theme.font_heading ?? null) === f.heading &&
      (theme.font_body ?? null) === f.body,
  );
  return found?.id ?? null;
}
