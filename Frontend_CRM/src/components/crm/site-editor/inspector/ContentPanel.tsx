/**
 * Zakładka „Treść” inspektora: pola modułu generowane z MODULE_FIELDS.
 */
"use client";

import { Plus, Trash2 } from "@/components/crm/icons";
import {
  MAX_STATS_ITEMS,
  MODULE_FIELDS,
  type ModuleField,
  type SiteModule,
  type StatsItem,
} from "@/lib/site/layout";
import type { Locale } from "@/lib/i18n";
import { toLocalized, type LocalizedString } from "@/lib/site/localized";
import { inputClass } from "./controls";

export function ContentPanel({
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
