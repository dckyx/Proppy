/**
 * Zakładka „Motyw” inspektora: palety, kolory, czcionki, zaokrąglenia.
 */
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
import { BASE_COLORS } from "./StylePanel";
import { Segmented } from "./controls";

export function ThemePanel({
  theme,
  onTheme,
}: {
  theme: AgencyThemeSettings;
  onTheme: (patch: Partial<AgencyThemeSettings>, key?: string) => void;
}) {
  const activePreset = matchPreset(theme);
  const activeFont = matchFontPair(theme);
  const isBase = COLOR_FIELDS.every(
    ({ key }) =>
      (theme[key] || "").toLowerCase() === BASE_COLORS[key].toLowerCase(),
  );

  return (
    <div className="space-y-5">
      <section className="space-y-2">
        <span className="text-xs text-foreground/55">Gotowe motywy</span>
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
                  // Przesuwanie suwaka = wiele zdarzeń; klucz łączy je w jeden krok historii.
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
