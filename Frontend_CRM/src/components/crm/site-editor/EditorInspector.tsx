/**
 * Prawy panel edytora — inspektor zaznaczonego modułu i motywu strony.
 *
 * Zakładki:
 *  - Treść: pola tekstowe modułu (generowane z MODULE_FIELDS),
 *  - Styl:  tło, odstępy, wyrównanie, szerokość, ramka,
 *  - Motyw: gotowe palety, własne kolory, czcionki, zaokrąglenia.
 */
"use client";

import { Switch } from "@/components/ui/Switch";
import Link from "next/link";
import {
  Copy,
  MousePointerClick,
  Paintbrush,
  Palette,
  Plus,
  RotateCcw,
  Trash2,
  Type,
} from "@/components/crm/icons";
import type { ModuleAction } from "@/lib/site-editor/protocol";
import {
  MAX_STATS_ITEMS,
  MODULE_FIELDS,
  MODULE_LABELS,
  SIZE_HINTS,
  STYLE_OPTIONS,
  resolveStyle,
  type ModuleField,
  type ModuleStyle,
  type SiteModule,
  type StatsItem,
} from "@/lib/site-layout";
import {
  COLOR_FIELDS,
  FONT_PAIRS,
  RADIUS_OPTIONS,
  THEME_PRESETS,
  matchFontPair,
  matchPreset,
} from "@/lib/site-themes";
import { DEFAULT_THEME } from "@/lib/agency-settings";
import type { Locale } from "@/lib/i18n";
import { toLocalized, type LocalizedString } from "@/lib/localized";
import type { AgencyThemeSettings } from "@/types";
import { MODULE_ICONS } from "./EditorPalette";

export type InspectorTab = "content" | "style" | "theme";

const TABS: { id: InspectorTab; label: string; icon: typeof Type }[] = [
  { id: "content", label: "Treść", icon: Type },
  { id: "style", label: "Styl", icon: Paintbrush },
  { id: "theme", label: "Motyw", icon: Palette },
];

type InspectorProps = {
  tab: InspectorTab;
  onTab: (tab: InspectorTab) => void;
  selected: SiteModule | null;
  theme: AgencyThemeSettings;
  /** Język aktualnie podglądany — podświetlamy odpowiadające pole. */
  contentLocale: Locale;
  onProp: (id: string, path: string, value: unknown) => void;
  onStyle: (id: string, patch: Partial<ModuleStyle> | null) => void;
  onTheme: (patch: Partial<AgencyThemeSettings>, key?: string) => void;
  onModuleAction: (id: string, action: ModuleAction) => void;
};

export function EditorInspector({
  tab,
  onTab,
  selected,
  theme,
  contentLocale,
  onProp,
  onStyle,
  onTheme,
  onModuleAction,
}: InspectorProps) {
  return (
    <div className="flex h-full flex-col">
      <div
        role="tablist"
        className="grid grid-cols-3 gap-1 rounded-agency bg-primary/[0.05] p-1"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => onTab(t.id)}
            className={[
              "flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition",
              tab === t.id
                ? "bg-background text-primary shadow-sm"
                : "text-foreground/55 hover:text-primary",
            ].join(" ")}
          >
            <t.icon size={13} strokeWidth={1.75} aria-hidden />
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
        {tab === "theme" ? (
          <ThemePanel theme={theme} onTheme={onTheme} />
        ) : !selected ? (
          <div className="flex flex-col items-center gap-2 px-4 py-12 text-center text-sm text-foreground/50">
            <MousePointerClick size={22} strokeWidth={1.5} aria-hidden />
            Kliknij moduł na podglądzie albo na liście, aby go edytować.
          </div>
        ) : (
          <>
            <SelectedHeader module={selected} onAction={onModuleAction} />
            {tab === "content" ? (
              <ContentPanel
                module={selected}
                contentLocale={contentLocale}
                onProp={onProp}
              />
            ) : (
              <StylePanel module={selected} onStyle={onStyle} />
            )}
          </>
        )}
      </div>
    </div>
  );
}

function SelectedHeader({
  module,
  onAction,
}: {
  module: SiteModule;
  onAction: (id: string, action: ModuleAction) => void;
}) {
  const Icon = MODULE_ICONS[module.type];
  return (
    <div className="mb-4 flex items-center gap-2 border-b border-primary/10 pb-3">
      <span className="flex h-7 w-7 items-center justify-center rounded-md bg-sky-500/10 text-sky-700">
        <Icon size={15} strokeWidth={1.75} aria-hidden />
      </span>
      <p className="min-w-0 flex-1 truncate text-sm font-semibold text-primary">
        {MODULE_LABELS[module.type]}
      </p>
      <IconButton
        label="Duplikuj"
        onClick={() => onAction(module.id, "duplicate")}
      >
        <Copy size={14} strokeWidth={1.75} aria-hidden />
      </IconButton>
      <IconButton
        label="Usuń"
        danger
        onClick={() => onAction(module.id, "remove")}
      >
        <Trash2 size={14} strokeWidth={1.75} aria-hidden />
      </IconButton>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Treść                                                               */
/* ------------------------------------------------------------------ */

const inputClass =
  "w-full rounded-agency border border-primary/15 bg-background px-2.5 py-1.5 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20";

const BACKGROUND_SWATCH: Record<string, string> = {
  none: "bg-background border border-dashed border-foreground/25",
  soft: "bg-primary/10",
  primary: "bg-primary",
  dark: "bg-secondary",
  accent: "bg-accent",
};

function ContentPanel({
  module,
  contentLocale,
  onProp,
}: {
  module: SiteModule;
  contentLocale: Locale;
  onProp: (id: string, path: string, value: unknown) => void;
}) {
  const props = module.props as Record<string, unknown>;
  return (
    <div className="space-y-3">
      <p className="rounded-md bg-primary/[0.04] px-2 py-1.5 text-[11px] leading-snug text-foreground/55">
        Każdy tekst ma wersję PL i EN. Podgląd pokazuje:{" "}
        <strong>{contentLocale === "en" ? "English" : "Polski"}</strong>.
      </p>
      {MODULE_FIELDS[module.type].map((field) => (
        <FieldInput
          key={field.key}
          field={field}
          value={props[field.key]}
          contentLocale={contentLocale}
          onChange={(v) => onProp(module.id, field.key, v)}
        />
      ))}
      {module.type === "stats" ? (
        <StatsItemsEditor
          items={module.props.items ?? []}
          contentLocale={contentLocale}
          onChange={(items) => onProp(module.id, "items", items)}
        />
      ) : null}
      <p className="pt-2 text-[11px] leading-snug text-foreground/40">
        Teksty możesz też edytować na podglądzie: kliknij w tekst (zapisze
        wersję aktualnie wybranego języka treści).
      </p>
    </div>
  );
}

function FieldInput({
  field,
  value,
  contentLocale,
  onChange,
}: {
  field: ModuleField;
  value: unknown;
  contentLocale: Locale;
  onChange: (value: unknown) => void;
}) {
  if (field.kind === "checkbox") {
    return (
      <label className="flex items-center gap-2 text-sm text-foreground/75">
        <input
          type="checkbox"
          checked={value !== false}
          onChange={(e) => onChange(e.target.checked)}
          className="h-4 w-4 accent-sky-600"
        />
        {field.label}
      </label>
    );
  }

  if (field.localized && (field.kind === "text" || field.kind === "textarea")) {
    const loc = toLocalized(value);
    function setLang(lang: Locale, next: string) {
      onChange({ pl: loc.pl, en: loc.en, [lang]: next });
    }
    return (
      <div className="space-y-1.5">
        <span className="text-xs text-foreground/55">{field.label}</span>
        <LocalizedTextInputs
          value={loc}
          multiline={field.kind === "textarea"}
          contentLocale={contentLocale}
          onChangePl={(v) => setLang("pl", v)}
          onChangeEn={(v) => setLang("en", v)}
        />
      </div>
    );
  }

  return (
    <label className="block space-y-1">
      <span className="text-xs text-foreground/55">{field.label}</span>
      {field.kind === "textarea" ? (
        <textarea
          rows={4}
          value={String(value ?? "")}
          onChange={(e) => onChange(e.target.value)}
          className={inputClass}
        />
      ) : field.kind === "select" ? (
        <select
          value={String(value ?? field.options?.[0]?.value ?? "")}
          onChange={(e) =>
            onChange(
              typeof value === "number"
                ? Number(e.target.value)
                : e.target.value,
            )
          }
          className={inputClass}
        >
          {field.options?.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : field.kind === "number" ? (
        <input
          type="number"
          min={field.min}
          max={field.max}
          value={Number(value ?? field.min ?? 0)}
          onChange={(e) => {
            const n = Number(e.target.value);
            const min = field.min ?? -Infinity;
            const max = field.max ?? Infinity;
            onChange(
              Math.min(max, Math.max(min, Number.isFinite(n) ? n : min)),
            );
          }}
          className={inputClass}
        />
      ) : (
        <input
          type={field.kind === "url" ? "url" : "text"}
          value={String(value ?? "")}
          placeholder={
            field.kind === "url" ? "/oferty lub https://…" : undefined
          }
          onChange={(e) => onChange(e.target.value)}
          className={inputClass}
        />
      )}
    </label>
  );
}

/** Dwa pola PL / EN — aktywny język treści lekko podświetlony. */
function LocalizedTextInputs({
  value,
  multiline,
  contentLocale,
  onChangePl,
  onChangeEn,
}: {
  value: LocalizedString;
  multiline?: boolean;
  contentLocale: Locale;
  onChangePl: (v: string) => void;
  onChangeEn: (v: string) => void;
}) {
  const rows: {
    lang: Locale;
    label: string;
    val: string;
    onChange: (v: string) => void;
  }[] = [
    { lang: "pl", label: "PL", val: value.pl, onChange: onChangePl },
    { lang: "en", label: "ENG", val: value.en, onChange: onChangeEn },
  ];
  return (
    <div className="space-y-1.5">
      {rows.map((row) => {
        const active = contentLocale === row.lang;
        return (
          <label
            key={row.lang}
            className={[
              "flex items-start gap-2 rounded-md border px-2 py-1.5 transition",
              active
                ? "border-sky-500/50 bg-sky-500/[0.06]"
                : "border-primary/10 bg-background",
            ].join(" ")}
          >
            <span className="mt-1.5 w-9 shrink-0 text-[11px] font-semibold tracking-wide text-foreground/50">
              {row.label}
            </span>
            {multiline ? (
              <textarea
                rows={3}
                value={row.val}
                onChange={(e) => row.onChange(e.target.value)}
                className={`${inputClass} border-0 bg-transparent px-0 py-1 shadow-none focus:ring-0`}
              />
            ) : (
              <input
                type="text"
                value={row.val}
                onChange={(e) => row.onChange(e.target.value)}
                className={`${inputClass} border-0 bg-transparent px-0 py-1 shadow-none focus:ring-0`}
              />
            )}
          </label>
        );
      })}
    </div>
  );
}

function StatsItemsEditor({
  items,
  contentLocale,
  onChange,
}: {
  items: StatsItem[];
  contentLocale: Locale;
  onChange: (items: StatsItem[]) => void;
}) {
  function update(index: number, patch: Partial<StatsItem>) {
    onChange(items.map((it, i) => (i === index ? { ...it, ...patch } : it)));
  }
  return (
    <div className="space-y-3">
      <span className="text-xs text-foreground/55">Liczby</span>
      {items.map((item, i) => (
        <div
          key={i}
          className="space-y-1.5 rounded-agency border border-primary/10 p-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-foreground/45">
              Pozycja {i + 1}
            </span>
            <button
              type="button"
              disabled={items.length <= 1}
              onClick={() => onChange(items.filter((_, j) => j !== i))}
              className="rounded p-1 text-foreground/40 hover:text-red-600 disabled:opacity-30"
              aria-label={`Usuń pozycję ${i + 1}`}
            >
              <Trash2 size={13} strokeWidth={1.75} aria-hidden />
            </button>
          </div>
          <div className="space-y-1">
            <span className="text-[11px] text-foreground/45">Wartość</span>
            <LocalizedTextInputs
              value={toLocalized(item.value)}
              contentLocale={contentLocale}
              onChangePl={(v) =>
                update(i, { value: { ...toLocalized(item.value), pl: v } })
              }
              onChangeEn={(v) =>
                update(i, { value: { ...toLocalized(item.value), en: v } })
              }
            />
          </div>
          <div className="space-y-1">
            <span className="text-[11px] text-foreground/45">Opis</span>
            <LocalizedTextInputs
              value={toLocalized(item.label)}
              contentLocale={contentLocale}
              onChangePl={(v) =>
                update(i, { label: { ...toLocalized(item.label), pl: v } })
              }
              onChangeEn={(v) =>
                update(i, { label: { ...toLocalized(item.label), en: v } })
              }
            />
          </div>
        </div>
      ))}
      {items.length < MAX_STATS_ITEMS ? (
        <button
          type="button"
          onClick={() =>
            onChange([
              ...items,
              {
                value: toLocalized(""),
                label: toLocalized(""),
              },
            ])
          }
          className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 hover:text-sky-900"
        >
          <Plus size={13} strokeWidth={1.75} aria-hidden />
          Dodaj liczbę
        </button>
      ) : null}
    </div>
  );
}

function StylePanel({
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

/* ------------------------------------------------------------------ */
/* Motyw strony                                                        */
/* ------------------------------------------------------------------ */

/** Kolory bazowe motywu (to, od czego startuje każde nowe biuro). */
const BASE_COLORS = {
  primary_color: DEFAULT_THEME.primary_color,
  secondary_color: DEFAULT_THEME.secondary_color,
  accent_color: DEFAULT_THEME.accent_color,
  background_color: DEFAULT_THEME.background_color,
  text_color: DEFAULT_THEME.text_color,
} as const;

function ThemePanel({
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

/* ------------------------------------------------------------------ */
/* Małe kontrolki                                                      */
/* ------------------------------------------------------------------ */

function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="space-y-1.5">
      <span className="text-xs text-foreground/55">{label}</span>
      <div className="flex rounded-md bg-primary/[0.05] p-0.5">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            aria-pressed={value === o.value}
            className={[
              "flex-1 rounded px-2 py-1 text-xs transition",
              value === o.value
                ? "bg-background font-medium text-primary shadow-sm"
                : "text-foreground/55 hover:text-primary",
            ].join(" ")}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between text-sm text-foreground/75">
      {label}
      <Switch
        checked={checked}
        onChange={onChange}
        label={label}
        size="sm"
        onClass="bg-sky-600"
      />
    </label>
  );
}

export function IconButton({
  label,
  onClick,
  disabled,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={[
        "rounded-md p-1.5 transition disabled:opacity-35",
        danger
          ? "text-red-600/70 hover:bg-red-500/10 hover:text-red-700"
          : "text-foreground/55 hover:bg-primary/5 hover:text-primary",
      ].join(" ")}
    >
      {children}
    </button>
  );
}
