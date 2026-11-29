/**
 * Motyw jasny/ciemny dla warstwy marketingowej SaaS (nie tenanta).
 *
 * Preferencja w localStorage; tryb „system” nasłuchuje prefers-color-scheme.
 */
"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export type SaasTheme = "light" | "dark" | "system";

type SaasThemeContextValue = {
  theme: SaasTheme;
  setTheme: (theme: SaasTheme) => void;
  resolved: "light" | "dark";
};

const SaasThemeContext = createContext<SaasThemeContextValue | null>(null);
const STORAGE_KEY = "proppy-saas-theme";

function getSystemTheme(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function applyTheme(theme: SaasTheme) {
  const resolved = theme === "system" ? getSystemTheme() : theme;
  document.documentElement.classList.toggle("dark", resolved === "dark");
  document.documentElement.style.colorScheme = resolved;
  return resolved;
}

export function SaasThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<SaasTheme>("system");
  const [resolved, setResolved] = useState<"light" | "dark">("light");

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY) as SaasTheme | null;
    const initial =
      saved === "light" || saved === "dark" || saved === "system"
        ? saved
        : "system";
    setThemeState(initial);
    setResolved(applyTheme(initial));

    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      setThemeState((current) => {
        if (current === "system") {
          setResolved(applyTheme("system"));
        }
        return current;
      });
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  function setTheme(next: SaasTheme) {
    setThemeState(next);
    localStorage.setItem(STORAGE_KEY, next);
    setResolved(applyTheme(next));
  }

  return (
    <SaasThemeContext.Provider value={{ theme, setTheme, resolved }}>
      {children}
    </SaasThemeContext.Provider>
  );
}

export function useSaasTheme() {
  const ctx = useContext(SaasThemeContext);
  if (!ctx) {
    throw new Error("useSaasTheme must be used inside SaasThemeProvider");
  }
  return ctx;
}
