/**
 * Provider motywu panelu CRM (jasny/ciemny + kolor akcentu).
 * Preferencje trzymamy w localStorage przeglądarki.
 */

"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  CRM_THEME_STORAGE_KEY,
  crmAccentVars,
  crmSurfaceVars,
  DEFAULT_CRM_ACCENT,
  DEFAULT_CRM_MODE,
  getAccentPack,
  parseCrmThemePrefs,
  type CrmAccentId,
  type CrmColorMode,
  type CrmThemePrefs,
} from "@/lib/crm/theme";

type CrmThemeContextValue = {
  mode: CrmColorMode;
  accent: CrmAccentId;
  setMode: (mode: CrmColorMode) => void;
  setAccent: (accent: CrmAccentId) => void;
  toggleMode: () => void;
};

const CrmThemeContext = createContext<CrmThemeContextValue | null>(null);

function buildStyle(prefs: CrmThemePrefs): CSSProperties {
  return {
    ...crmSurfaceVars(prefs.mode),
    ...crmAccentVars(prefs.accent, prefs.mode),
  } as CSSProperties;
}

export function CrmThemeProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<CrmThemePrefs>({
    mode: DEFAULT_CRM_MODE,
    accent: DEFAULT_CRM_ACCENT,
  });
  const [ready, setReady] = useState(false);

  // Po montażu wczytaj zapisane ustawienia (unika hydracji SSR)
  useEffect(() => {
    const stored = parseCrmThemePrefs(
      localStorage.getItem(CRM_THEME_STORAGE_KEY),
    );
    setPrefs(stored);
    setReady(true);
  }, []);

  // Zapisuj przy każdej zmianie
  useEffect(() => {
    if (!ready) return;
    localStorage.setItem(CRM_THEME_STORAGE_KEY, JSON.stringify(prefs));
  }, [prefs, ready]);

  const setMode = useCallback((mode: CrmColorMode) => {
    setPrefs((p) => ({ ...p, mode }));
  }, []);

  const setAccent = useCallback((accent: CrmAccentId) => {
    setPrefs((p) => ({ ...p, accent }));
  }, []);

  const toggleMode = useCallback(() => {
    setPrefs((p) => ({
      ...p,
      mode: p.mode === "light" ? "dark" : "light",
    }));
  }, []);

  const value = useMemo(
    () => ({
      mode: prefs.mode,
      accent: prefs.accent,
      setMode,
      setAccent,
      toggleMode,
    }),
    [prefs.mode, prefs.accent, setMode, setAccent, toggleMode],
  );

  const pack = getAccentPack(prefs.accent);

  return (
    <CrmThemeContext.Provider value={value}>
      <div
        className={[
          "flex min-h-full flex-1 flex-col bg-[var(--crm-canvas)] text-foreground transition-colors",
          prefs.mode === "dark" ? "dark" : "",
        ].join(" ")}
        style={buildStyle(prefs)}
        data-crm-mode={prefs.mode}
        data-crm-accent={pack.id}
      >
        {children}
      </div>
    </CrmThemeContext.Provider>
  );
}

export function useCrmTheme() {
  const ctx = useContext(CrmThemeContext);
  if (!ctx) {
    throw new Error("useCrmTheme musi być użyte wewnątrz CrmThemeProvider");
  }
  return ctx;
}
