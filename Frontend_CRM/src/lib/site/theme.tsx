/** Zamiana theme_settings biura na zmienne CSS (--agency-*) */
import type { CSSProperties, ReactNode } from "react";
import {
  DEFAULT_THEME,
  normalizeTheme,
  type NormalizedTheme,
} from "@/lib/site/agency-settings";
import type { AgencyPublicProfile, AgencyThemeSettings } from "@/types";

/** Zamienia theme_settings na style inline ze zmiennymi dla Tailwinda */
function themeStyle(
  theme?: AgencyThemeSettings | NormalizedTheme | null,
): CSSProperties {
  const t = normalizeTheme(theme ?? DEFAULT_THEME);
  const style: CSSProperties & Record<string, string> = {
    "--agency-primary": t.primary_color,
    "--agency-secondary": t.secondary_color,
    "--agency-accent": t.accent_color,
    "--agency-background": t.background_color,
    "--agency-foreground": t.text_color,
    "--agency-muted": t.background_color,
    "--agency-radius": t.border_radius,
  };

  if (t.font_heading) {
    style["--agency-font-heading"] = t.font_heading;
  }
  if (t.font_body) {
    style["--agency-font-body"] = t.font_body;
  }

  return style;
}

/** Nazwy zmiennych czcionek */
const THEME_FONT_VARS = [
  "--agency-font-heading",
  "--agency-font-body",
] as const;

/** Nałożenie motywu na istniejący element strony */
export function applyThemeToElement(
  el: HTMLElement,
  theme?: AgencyThemeSettings | NormalizedTheme | null,
) {
  const vars = themeStyle(theme) as Record<string, string>;
  for (const name of THEME_FONT_VARS) {
    if (!vars[name]) el.style.removeProperty(name);
  }
  for (const [name, value] of Object.entries(vars)) {
    el.style.setProperty(name, value);
  }
  el.dataset.siteStyle = normalizeTheme(theme ?? DEFAULT_THEME).site_style;
}

/** Opakowanie interfejsu motywem biura (z bootstrapu albo z profilu z API) */
export function AgencyShell({
  agency,
  theme,
  className,
  children,
}: {
  agency: AgencyPublicProfile | null;
  theme?: AgencyThemeSettings | NormalizedTheme | null;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={className}
      style={themeStyle(theme ?? agency?.theme_settings)}
      data-agency={agency?.name}
      data-site-style={normalizeTheme(theme ?? agency?.theme_settings).site_style}
      data-agency-shell=""
    >
      {children}
    </div>
  );
}
