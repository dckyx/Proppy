/**
 * Zakładka „Styl” inspektora: tło, odstępy, wyrównanie, szerokość, ramka.
 */
"use client";

import { RotateCcw } from "@/components/crm/icons";
import {
  SIZE_HINTS,
  STYLE_OPTIONS,
  resolveStyle,
  type ModuleStyle,
  type SiteModule,
} from "@/lib/site/layout";
import { DEFAULT_THEME } from "@/lib/site/agency-settings";
import { BACKGROUND_SWATCH, Segmented, Toggle } from "./controls";

export function StylePanel({
  module,
  onStyle,
}: {
  module: SiteModule;
  onStyle: (id: string, patch: Partial<ModuleStyle> | null) => void;
}) {
  const style = resolveStyle(module);
  const set = (patch: Partial<ModuleStyle>) => onStyle(module.id, patch);

  return (
    <div className="space-y-4">
      {/* Rozmiar zmienia układ modułu, nie tylko skalę — opis pod przyciskami. */}
      <div className="space-y-1.5">
        <Segmented
          label="Rozmiar modułu"
          options={STYLE_OPTIONS.size}
          value={style.size}
          onChange={(v) => set({ size: v })}
        />
        <p className="rounded-md bg-primary/[0.04] px-2 py-1.5 text-[11px] leading-snug text-foreground/55">
          {SIZE_HINTS[module.type][style.size]}
        </p>
      </div>

      <div className="space-y-1.5">
        <span className="text-xs text-foreground/55">Tło sekcji</span>
        <div className="grid grid-cols-5 gap-1.5">
          {STYLE_OPTIONS.background.map((o) => (
            <button
              key={o.value}
              type="button"
              onClick={() => set({ background: o.value })}
              aria-pressed={style.background === o.value}
              className={[
                "flex flex-col items-center gap-1 rounded-md p-1.5 text-[10px] transition",
                style.background === o.value
                  ? "bg-sky-500/10 text-sky-800 ring-1 ring-sky-500"
                  : "text-foreground/60 hover:bg-primary/5",
              ].join(" ")}
            >
              <span
                className={`h-6 w-full rounded ${BACKGROUND_SWATCH[o.value]}`}
              />
              {o.label}
            </button>
          ))}
        </div>
      </div>

      <Segmented
        label="Odstępy wewnętrzne"
        options={STYLE_OPTIONS.padding}
        value={style.padding}
        onChange={(v) => set({ padding: v })}
      />
      <Segmented
        label="Wyrównanie"
        options={STYLE_OPTIONS.align}
        value={style.align}
        onChange={(v) => set({ align: v })}
      />
      <Segmented
        label="Szerokość"
        options={STYLE_OPTIONS.width}
        value={style.width}
        onChange={(v) => set({ width: v })}
      />

      <div className="space-y-2">
        <Toggle
          label="Zaokrąglone rogi"
          checked={style.rounded}
          onChange={(v) => set({ rounded: v })}
        />
        <Toggle
          label="Obramowanie"
          checked={style.border}
          onChange={(v) => set({ border: v })}
        />
      </div>

      <button
        type="button"
        onClick={() => onStyle(module.id, null)}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground/55 hover:text-primary"
      >
        <RotateCcw size={13} strokeWidth={1.75} aria-hidden />
        Przywróć domyślny styl
      </button>
    </div>
  );
}

/** Kolory bazowe motywu (to, od czego startuje każde nowe biuro). */

export const BASE_COLORS = {
  primary_color: DEFAULT_THEME.primary_color,
  secondary_color: DEFAULT_THEME.secondary_color,
  accent_color: DEFAULT_THEME.accent_color,
  background_color: DEFAULT_THEME.background_color,
  text_color: DEFAULT_THEME.text_color,
} as const;
