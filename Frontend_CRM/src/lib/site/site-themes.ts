/**
 * Gotowe motywy strony biura + zestawy czcionek i zaokrągleń.
 *
 * Motyw to po prostu fragment theme_settings (kolory). Czcionki korzystają
 * z fontów systemowych, żeby nie dociągać dodatkowych plików.
 */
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
    id: "sea",
    name: "Morski",
    colors: {
      primary_color: "#0f2a44",
      secondary_color: "#1d4e73",
      accent_color: "#4fb0c6",
      background_color: "#f3f7fa",
      text_color: "#102030",
    },
  },
  {
    id: "forest",
    name: "Leśny",
    colors: {
      primary_color: "#1e3d2a",
      secondary_color: "#2f5d3f",
      accent_color: "#a3c46b",
      background_color: "#f4f7f0",
      text_color: "#17261c",
    },
  },
  {
    id: "terracotta",
    name: "Terakota",
    colors: {
      primary_color: "#5a2a1a",
      secondary_color: "#7a3b22",
      accent_color: "#e09f6b",
      background_color: "#fbf5ef",
      text_color: "#2a1a12",
    },
  },
  {
    id: "graphite",
    name: "Grafit",
    colors: {
      primary_color: "#1f2328",
      secondary_color: "#3a4049",
      accent_color: "#e2b340",
      background_color: "#f6f6f4",
      text_color: "#1b1d20",
    },
  },
  {
    id: "lavender",
    name: "Lawenda",
    colors: {
      primary_color: "#3b2e5a",
      secondary_color: "#574582",
      accent_color: "#d8a7c9",
      background_color: "#f8f6fb",
      text_color: "#231c33",
    },
  },
  {
    id: "night",
    name: "Nocny",
    colors: {
      primary_color: "#e8d5a8",
      secondary_color: "#c8b68a",
      accent_color: "#6fb3a8",
      background_color: "#12161b",
      text_color: "#e8eaed",
    },
  },
];

type FontPair = {
  id: string;
  name: string;
  heading: string | null;
  body: string | null;
};

/** null = domyślna czcionka aplikacji (Geist). */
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

/** Który preset pasuje do aktualnych kolorów (do podświetlenia w UI). */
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
