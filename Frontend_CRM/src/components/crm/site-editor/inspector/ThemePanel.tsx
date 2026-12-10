/** Zakładka "Motyw": palety, kolory, czcionki i zaokrąglenia */
"use client";

import Link from "next/link";
import { RotateCcw } from "@/components/crm/icons";
import {
  COLOR_FIELDS,
  FONT_PAIRS,
  RADIUS_OPTIONS,
  THEME_PRESETS,
  matchFontPair,
  matchPreset,
} from "@/lib/site/site-themes";
import type { AgencyThemeSettings } from "@/types";
import {
  SITE_STYLES,
  resolveSiteStyle,
  type SiteStyleId,
} from "@/lib/site/site-styles";
import { BASE_COLORS } from "./StylePanel";
import { Segmented } from "./controls";

/** Miniatura stylu: nagłówek, karta i przycisk narysowane kolorami i kształtami danego stylu */
function StyleThumb({ id }: { id: SiteStyleId }) {
  const style = SITE_STYLES.find((x) => x.id === id)!;
  const c = style.theme;
  const radius =
    id === "editorial" ? 0 : id === "glass" ? 10 : id === "minimal" ? 3 : 6;
  const glass = id === "glass";
  const border = glass
    ? "1px solid #ffffffcc"
    : `1px solid ${c.primary_color}22`;
  const panel = glass ? "#ffffff99" : undefined;
  return (
    <span
      aria-hidden
      className="block overflow-hidden rounded"
      style={{
        backgroundColor: c.background_color,
        backgroundImage: glass
          ? `radial-gradient(circle at 10% 0%, ${c.accent_color}66, transparent 60%)`
          : undefined,
        padding: 6,
      }}
    >
      <span
        className="mb-1.5 flex h-3 items-center justify-between px-1.5"
        style={{
          border,
          backgroundColor: panel,
          borderRadius: id === "classic" || glass ? 99 : radius,
          borderWidth: id === "editorial" ? "0 0 2px" : undefined,
        }}
      >
        <span
          className="h-1 w-4 rounded-sm"
          style={{ backgroundColor: c.primary_color }}
        />
        <span
          className="h-1 w-6 rounded-sm opacity-50"
          style={{ backgroundColor: c.primary_color }}
        />
      </span>
      <span className="flex gap-1.5">
        <span
          className="h-9 flex-1 p-1"
          style={{ border, borderRadius: radius, backgroundColor: panel }}
        >
          <span className="block h-4 rounded-[1px] opacity-30" style={{ backgroundColor: c.secondary_color }} />
          <span className="mt-1 block h-1 w-3/4 rounded-sm" style={{ backgroundColor: c.primary_color }} />
        </span>
        <span className="flex w-1/3 flex-col justify-center gap-1">
          <span className="h-1.5 rounded-sm" style={{ backgroundColor: c.text_color, opacity: 0.7 }} />
          <span
            className="h-2.5"
            style={{
              backgroundColor: c.primary_color,
              borderRadius: id === "classic" || glass ? 99 : radius,
            }}
          />
          <span className="h-1 w-1/2 rounded-sm" style={{ backgroundColor: c.accent_color }} />
        </span>
      </span>
    </span>
  );
}

export function ThemePanel({
  theme,
  onTheme,
}: {
  theme: AgencyThemeSettings;
  onTheme: (patch: Partial<AgencyThemeSettings>, key?: string) => void;
}) {
  const activeStyle = resolveSiteStyle(theme.site_style);
  const activePreset = matchPreset(theme);
  const activeFont = matchFontPair(theme);
  const isBase = COLOR_FIELDS.every(
    ({ key }) =>
      (theme[key] || "").toLowerCase() === BASE_COLORS[key].toLowerCase(),
  );

  return (
    <div className="space-y-5">
      <section className="space-y-2">
        <span className="text-xs text-foreground/55">Styl strony</span>
        <div className="grid grid-cols-1 gap-1.5 min-[420px]:grid-cols-2">
          {SITE_STYLES.map((st) => (
            <button
              key={st.id}
              type="button"
              // styl ustawia kolory, czcionki i zaokrąglenia, które można potem zmienić ręcznie
              onClick={() => onTheme({ ...st.theme, site_style: st.id })}
              aria-pressed={activeStyle === st.id}
              title={st.description}
              className={[
                "rounded-md border p-2 text-left transition",
                activeStyle === st.id
                  ? "border-sky-500 ring-1 ring-sky-500"
                  : "border-primary/10 hover:border-primary/30",
              ].join(" ")}
            >
              <StyleThumb id={st.id} />
              <span className="mt-1.5 block text-xs font-medium text-primary">
                {st.name}
              </span>
              <span className="block text-[11px] leading-snug text-foreground/50">
                {st.description}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-2">
        <span className="text-xs text-foreground/55">Palety kolorów</span>
        <div className="grid grid-cols-2 gap-1.5">
          {THEME_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onTheme(preset.colors)}
              aria-pressed={activePreset === preset.id}
              className={[
                "rounded-md border p-2 text-left transition",
                activePreset === preset.id
                  ? "border-sky-500 ring-1 ring-sky-500"
                  : "border-primary/10 hover:border-primary/30",
              ].join(" ")}
            >
              <span
                className="flex h-8 overflow-hidden rounded"
                style={{ backgroundColor: preset.colors.background_color }}
              >
                {(
                  ["primary_color", "secondary_color", "accent_color"] as const
                ).map((k) => (
                  <span
                    key={k}
                    className="m-1 flex-1 rounded-sm"
                    style={{ backgroundColor: preset.colors[k] }}
                  />
                ))}
              </span>
              <span className="mt-1.5 block text-xs font-medium text-primary">
                {preset.name}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-foreground/55">Własne kolory</span>
          <button
            type="button"
            onClick={() => onTheme(BASE_COLORS)}
            disabled={isBase}
            title="Wraca do podstawowego zestawu kolorów platformy"
            className="inline-flex items-center gap-1 rounded-md border border-primary/15 px-2 py-1 text-[11px] font-medium text-primary transition hover:bg-primary/5 disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent"
          >
            <RotateCcw size={12} strokeWidth={2} aria-hidden />
            Przywróć kolory bazowe
          </button>
        </div>
        <div className="space-y-1.5">
          {COLOR_FIELDS.map(({ key, label }) => {
            const value = theme[key] || "#000000";
            return (
              <label key={key} className="flex items-center gap-2 text-sm">
                <input
                  type="color"
                  value={value}
                  // przesuwanie suwaka to wiele zdarzeń, a klucz łączy je w jeden krok historii
                  onChange={(e) =>
                    onTheme({ [key]: e.target.value }, `theme:${key}`)
                  }
                  className="h-7 w-9 cursor-pointer rounded border border-primary/15 bg-transparent p-0.5"
                />
                <span className="flex-1 text-foreground/75">{label}</span>
                <code className="text-[11px] uppercase text-foreground/45">
                  {value}
                </code>
              </label>
            );
          })}
        </div>
      </section>

      <section className="space-y-2">
        <span className="text-xs text-foreground/55">Czcionki</span>
        <div className="space-y-1">
          {FONT_PAIRS.map((pair) => (
            <button
              key={pair.id}
              type="button"
              onClick={() =>
                onTheme({ font_heading: pair.heading, font_body: pair.body })
              }
              aria-pressed={activeFont === pair.id}
              className={[
                "flex w-full items-center gap-3 rounded-md border px-2.5 py-1.5 text-left transition",
                activeFont === pair.id
                  ? "border-sky-500 bg-sky-500/[0.06]"
                  : "border-primary/10 hover:border-primary/30",
              ].join(" ")}
            >
              <span
                className="w-8 text-lg font-semibold text-primary"
                style={{ fontFamily: pair.heading ?? undefined }}
              >
                Aa
              </span>
              <span className="text-xs text-foreground/70">{pair.name}</span>
            </button>
          ))}
        </div>
      </section>

      <Segmented
        label="Zaokrąglenia"
        options={RADIUS_OPTIONS}
        value={theme.border_radius ?? "0.75rem"}
        onChange={(v) => onTheme({ border_radius: v })}
      />

      <p className="text-[11px] leading-snug text-foreground/45">
        Zmiany kolorów są widoczne w podglądzie od razu, a na stronie po
        „Opublikuj”. Logo, favicon i SEO ustawisz w{" "}
        <Link
          href="/crm/settings"
          className="font-medium text-primary underline-offset-2 hover:underline"
        >
          Ustawieniach biura
        </Link>
        .
      </p>
    </div>
  );
}
