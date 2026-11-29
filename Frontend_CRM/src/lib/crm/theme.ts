/**
 * Motyw panelu CRM — palety kolorów i zmienne CSS.
 * Tylko panel (nie strona publiczna biura).
 */

export type CrmAccentId =
  "forest" | "ocean" | "teal" | "amber" | "coral" | "ink";

export type CrmColorMode = "light" | "dark";

type CrmAccentPack = {
  id: CrmAccentId;
  label: string;
  /** Kolor przycisku na jasnym tle */
  light: string;
  /** Kolor przycisku na ciemnym tle */
  dark: string;
  /** Delikatny kolor pomocniczy */
  soft: string;
};

export const CRM_ACCENTS: readonly CrmAccentPack[] = [
  {
    id: "forest",
    label: "Las",
    light: "#166534",
    dark: "#4ade80",
    soft: "#86efac",
  },
  {
    id: "ocean",
    label: "Ocean",
    light: "#1d4ed8",
    dark: "#60a5fa",
    soft: "#93c5fd",
  },
  {
    id: "teal",
    label: "Morski",
    light: "#0f766e",
    dark: "#2dd4bf",
    soft: "#5eead4",
  },
  {
    id: "amber",
    label: "Bursztyn",
    light: "#b45309",
    dark: "#fbbf24",
    soft: "#fcd34d",
  },
  {
    id: "coral",
    label: "Koral",
    light: "#c2410c",
    dark: "#fb923c",
    soft: "#fdba74",
  },
  {
    id: "ink",
    label: "Atrament",
    light: "#3f3f46",
    dark: "#a1a1aa",
    soft: "#d4d4d8",
  },
] as const;

export const DEFAULT_CRM_ACCENT: CrmAccentId = "forest";
export const DEFAULT_CRM_MODE: CrmColorMode = "light";
export const CRM_THEME_STORAGE_KEY = "proppy-crm-panel-theme";

export type CrmThemePrefs = {
  mode: CrmColorMode;
  accent: CrmAccentId;
};

export function getAccentPack(id: CrmAccentId): CrmAccentPack {
  return CRM_ACCENTS.find((p) => p.id === id) ?? CRM_ACCENTS[0];
}

/** Kolor akcentu zależny od trybu jasny/ciemny. */
export function accentColorForMode(
  pack: CrmAccentPack,
  mode: CrmColorMode,
): string {
  return mode === "dark" ? pack.dark : pack.light;
}

/** Szare tła panelu. */
export function crmSurfaceVars(mode: CrmColorMode): Record<string, string> {
  if (mode === "dark") {
    return {
      "--agency-background": "#1d1d21",
      "--agency-foreground": "#f4f4f5",
      "--agency-muted": "#27272a",
      "--crm-canvas": "#131316",
    };
  }
  return {
    "--agency-background": "#ffffff",
    "--agency-foreground": "#18181b",
    "--agency-muted": "#f4f4f5",
    "--crm-canvas": "color-mix(in srgb, var(--agency-primary) 4%, #f4f4f5)",
  };
}

/** Kolory przycisków i akcentów. */
export function crmAccentVars(
  accentId: CrmAccentId,
  mode: CrmColorMode,
): Record<string, string> {
  const pack = getAccentPack(accentId);
  const primary = accentColorForMode(pack, mode);

  if (mode === "dark") {
    return {
      "--agency-primary": primary,
      "--agency-secondary": pack.soft,
      "--agency-accent": pack.soft,
      "--crm-button": primary,
      "--crm-button-fg": "#18181b",
      "--crm-accent": pack.soft,
    };
  }

  return {
    "--agency-primary": primary,
    "--agency-secondary": pack.soft,
    "--agency-accent": pack.soft,
    "--crm-button": primary,
    "--crm-button-fg": "#ffffff",
    "--crm-accent": pack.soft,
  };
}

/** Odczyt zapisanych preferencji z localStorage. */
export function parseCrmThemePrefs(raw: string | null): CrmThemePrefs {
  if (!raw) {
    return { mode: DEFAULT_CRM_MODE, accent: DEFAULT_CRM_ACCENT };
  }
  try {
    const data = JSON.parse(raw) as Partial<CrmThemePrefs>;
    const accent = CRM_ACCENTS.some((p) => p.id === data.accent)
      ? (data.accent as CrmAccentId)
      : DEFAULT_CRM_ACCENT;
    const mode = data.mode === "dark" ? "dark" : "light";
    return { mode, accent };
  } catch {
    return { mode: DEFAULT_CRM_MODE, accent: DEFAULT_CRM_ACCENT };
  }
}
