/**
 * Preferencje wyświetlania ofert na stronie biura + znak wodny na zdjęciach.
 * Ukryte dane nie opuszczają serwera: filtruje je publiczne API, a nie interfejs.
 */
"use client";

import { useState } from "react";
import { Loader2 } from "@/components/crm/icons";
import { buttonClass, FormField, useToast } from "@/components/crm/ui";
import { inputClass } from "@/components/crm/ui/form";
import { ImageUploadCard } from "@/components/crm/settings/ImageUploadCard";
import { rewatermarkPhotos } from "@/lib/crm/agency";
import type {
  AgencyThemeSettings,
  AgencyListingFlags,
  AgencyListingSettings,
  WatermarkSettings,
} from "@/types/agency";

type Props = {
  value: AgencyListingSettings;
  onChange: (next: AgencyListingSettings) => void;
  /** Czy biuro wgrało logo (potrzebne do znaku wodnego z logo). */
  watermarkImageUrl?: string | null;
  onWatermarkImage: (theme: AgencyThemeSettings) => void;
  /** Zapisuje ustawienia; „Zastosuj” działa na zapisanych ustawieniach. */
  onSaveBeforeApply: () => Promise<boolean>;
  logoUrl?: string | null;
};

type BoolKey = {
  [K in keyof AgencyListingFlags]: AgencyListingFlags[K] extends boolean
    ? K
    : never;
}[keyof AgencyListingFlags];

const VISIBILITY: { key: BoolKey; label: string; hint?: string }[] = [
  { key: "show_price", label: "Cena", hint: "Wyłączone: „Cena na zapytanie”." },
  { key: "show_price_per_m2", label: "Cena za m²" },
  { key: "show_map", label: "Mapa lokalizacji" },
  { key: "show_agent", label: "Karta opiekuna oferty" },
  { key: "show_agent_phone", label: "Telefon opiekuna" },
  { key: "show_agent_email", label: "E-mail opiekuna" },
  { key: "show_documents", label: "Dokumenty publiczne" },
  { key: "show_details", label: "Szczegóły (piętro, rok budowy…)" },
  { key: "show_features", label: "Ogrzewanie, media, udogodnienia" },
  { key: "show_hot_badge", label: "Plakietka „Gorąca oferta”" },
  {
    key: "show_status_badge",
    label: "Plakietki statusu (rezerwacja, sprzedana)",
  },
];

const ADDRESS_LEVELS: {
  value: AgencyListingFlags["address_level"];
  label: string;
}[] = [
  { value: "offer", label: "Według ustawień każdej oferty" },
  { value: "street", label: "Ulica bez numeru" },
  { value: "district", label: "Tylko dzielnica i miasto" },
  { value: "city", label: "Tylko miasto" },
];

const STATUSES = [
  { value: "active", label: "Aktywne" },
  { value: "reserved", label: "Rezerwacja" },
  { value: "sold", label: "Sprzedane" },
  { value: "rented", label: "Wynajęte" },
];

const SORTS: { value: AgencyListingFlags["default_sort"]; label: string }[] = [
  { value: "newest", label: "Od najnowszych" },
  { value: "price_asc", label: "Cena rosnąco" },
  { value: "price_desc", label: "Cena malejąco" },
  { value: "area_desc", label: "Powierzchnia malejąco" },
];

const POSITIONS: { value: WatermarkSettings["position"]; label: string }[] = [
  { value: "bottom_right", label: "Prawy dolny róg" },
  { value: "bottom_left", label: "Lewy dolny róg" },
  { value: "top_right", label: "Prawy górny róg" },
  { value: "top_left", label: "Lewy górny róg" },
  { value: "center", label: "Środek" },
  { value: "tiled", label: "Powtarzany na całym zdjęciu" },
];

function Check({
  checked,
  onChange,
  label,
  hint,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
  disabled?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-sm text-foreground/80">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 accent-[var(--agency-primary,#0c1f1a)]"
      />
      <span>
        {label}
        {hint ? (
          <span className="block text-[11px] text-foreground/45">{hint}</span>
        ) : null}
      </span>
    </label>
  );
}

const PREVIEW_POS: Record<WatermarkSettings["position"], string> = {
  bottom_right: "bottom-[3%] right-[3%]",
  bottom_left: "bottom-[3%] left-[3%]",
  top_right: "top-[3%] right-[3%]",
  top_left: "top-[3%] left-[3%]",
  center: "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2",
  tiled: "",
};

function WatermarkPreview({
  wm,
  markUrl,
}: {
  wm: WatermarkSettings;
  markUrl?: string | null;
}) {
  const style = {
    opacity: wm.opacity / 100,
    width: `${wm.position === "tiled" ? wm.size * 0.6 : wm.size}%`,
  };
  const mark =
    wm.kind === "logo" ? (
      markUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={markUrl} alt="" style={style} className="h-auto" />
      ) : null
    ) : (
      <span
        style={{
          opacity: wm.opacity / 100,
          fontSize: `${Math.max(8, wm.size * 0.55)}px`,
        }}
        className="whitespace-nowrap font-bold text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.6)]"
      >
        {wm.text || "Twój tekst"}
      </span>
    );
  return (
    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-agency bg-gradient-to-br from-sky-300 via-emerald-200 to-amber-200">
      <div
        className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/25 to-transparent"
        aria-hidden
      />
      {wm.position === "tiled" ? (
        <div className="absolute inset-0 grid -rotate-[20deg] scale-125 grid-cols-3 place-items-center gap-4">
          {Array.from({ length: 9 }, (_, i) => (
            <div key={i}>{mark}</div>
          ))}
        </div>
      ) : (
        <div className={`absolute ${PREVIEW_POS[wm.position]}`}>{mark}</div>
      )}
      <span className="absolute left-2 top-2 rounded bg-black/40 px-1.5 py-0.5 text-[10px] text-white/80">
        Podgląd poglądowy
      </span>
    </div>
  );
}

export function ListingSettingsSection({
  value,
  onChange,
  logoUrl,
  watermarkImageUrl,
  onWatermarkImage,
  onSaveBeforeApply,
}: Props) {
  const { success, error } = useToast();
  const [applying, setApplying] = useState(false);
  const wm = value.watermark;

  const set = <K extends keyof AgencyListingFlags>(
    key: K,
    v: AgencyListingFlags[K],
  ) => onChange({ ...value, [key]: v });
  const setWm = (patch: Partial<WatermarkSettings>) =>
    onChange({ ...value, watermark: { ...wm, ...patch } });

  function toggleStatus(status: string, on: boolean) {
    const next = on
      ? [...value.public_statuses, status]
      : value.public_statuses.filter((s) => s !== status);
    // Zawsze musi zostać przynajmniej jeden status (inaczej strona byłaby pusta).
    if (next.length) set("public_statuses", next);
  }

  async function applyToExisting() {
    setApplying(true);
    try {
      // Serwer nakłada znak z zapisanych ustawień, więc najpierw je zapisujemy.
      if (!(await onSaveBeforeApply())) return;
      const r = await rewatermarkPhotos();
      success(
        "Uruchomiono",
        `Znak wodny jest nakładany na ${r.photos ?? "istniejące"} zdjęć w tle - to może potrwać chwilę.`,
      );
    } catch (e) {
      error(
        "Nie uruchomiono",
        e instanceof Error
          ? e.message
          : "Zapisz ustawienia i spróbuj ponownie.",
      );
    } finally {
      setApplying(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <p className="text-xs font-medium uppercase tracking-wide text-foreground/45">
          Co widzi odwiedzający
        </p>
        <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
          {VISIBILITY.map((v) => (
            <Check
              key={v.key}
              checked={value[v.key]}
              onChange={(c) => set(v.key, c)}
              label={v.label}
              hint={v.hint}
              disabled={
                (v.key === "show_agent_phone" ||
                  v.key === "show_agent_email") &&
                !value.show_agent
              }
            />
          ))}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <FormField
          label="Dokładność adresu na stronie"
          hint="Ukryte części adresu nie są wysyłane do przeglądarki."
        >
          <select
            value={value.address_level}
            onChange={(e) =>
              set(
                "address_level",
                e.target.value as AgencyListingFlags["address_level"],
              )
            }
            className={inputClass}
          >
            {ADDRESS_LEVELS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Domyślne sortowanie listy ofert">
          <select
            value={value.default_sort}
            onChange={(e) =>
              set(
                "default_sort",
                e.target.value as AgencyListingFlags["default_sort"],
              )
            }
            className={inputClass}
          >
            {SORTS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </FormField>
      </div>

      <div className="space-y-3">
        <p className="text-xs font-medium uppercase tracking-wide text-foreground/45">
          Oferty o statusie widoczne na stronie
        </p>
        <div className="flex flex-wrap gap-x-8 gap-y-2">
          {STATUSES.map((s) => (
            <Check
              key={s.value}
              checked={value.public_statuses.includes(s.value)}
              onChange={(c) => toggleStatus(s.value, c)}
              label={s.label}
            />
          ))}
        </div>
        <p className="text-[11px] text-foreground/45">
          Szkice i archiwum nigdy nie są publiczne.
        </p>
      </div>

      <div className="space-y-4 rounded-agency border border-primary/10 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-primary">
              Znak wodny na zdjęciach
            </p>
            <p className="text-xs text-foreground/50">
              Strona pokazuje zdjęcia ze znakiem, a oryginały bez znaku zostają
              na S3 i w CRM.
            </p>
          </div>
          <Check
            checked={wm.enabled}
            onChange={(c) => setWm({ enabled: c })}
            label="Włączony"
          />
        </div>

        <div
          className={[
            "grid gap-6 lg:grid-cols-[1fr_minmax(0,18rem)]",
            wm.enabled ? "" : "opacity-60",
          ].join(" ")}
        >
          <div className="space-y-4">
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="wm-kind"
                  checked={wm.kind === "text"}
                  onChange={() => setWm({ kind: "text" })}
                />
                Tekst
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="wm-kind"
                  checked={wm.kind === "logo"}
                  disabled={!logoUrl}
                  onChange={() => setWm({ kind: "logo" })}
                />
                Logo biura {logoUrl ? "" : "(najpierw wgraj logo)"}
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="wm-kind"
                  checked={wm.kind === "image"}
                  onChange={() => setWm({ kind: "image" })}
                />
                Inna grafika niż logo
              </label>
            </div>

            {wm.kind === "image" ? (
              <ImageUploadCard
                compact
                kind="watermark_image"
                title="Grafika znaku wodnego"
                hint="Używana tylko jako znak wodny na zdjęciach ofert (nie pojawia się na stronie ani w PDF)."
                url={watermarkImageUrl}
                onChange={onWatermarkImage}
              />
            ) : null}

            {wm.kind === "text" ? (
              <FormField label="Tekst znaku wodnego">
                <input
                  value={wm.text}
                  maxLength={60}
                  onChange={(e) => setWm({ text: e.target.value })}
                  className={inputClass}
                  placeholder="np. nazwa biura lub adres strony"
                />
              </FormField>
            ) : null}

            <FormField label="Położenie">
              <select
                value={wm.position}
                onChange={(e) =>
                  setWm({
                    position: e.target.value as WatermarkSettings["position"],
                  })
                }
                className={inputClass}
              >
                {POSITIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label={`Krycie: ${wm.opacity}%`}>
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={5}
                  value={wm.opacity}
                  onChange={(e) => setWm({ opacity: Number(e.target.value) })}
                  className="w-full"
                />
              </FormField>
              <FormField label={`Rozmiar: ${wm.size}% szerokości zdjęcia`}>
                <input
                  type="range"
                  min={5}
                  max={60}
                  step={1}
                  value={wm.size}
                  onChange={(e) => setWm({ size: Number(e.target.value) })}
                  className="w-full"
                />
              </FormField>
            </div>

            <Check
              checked={wm.apply_to_main_only}
              onChange={(c) => setWm({ apply_to_main_only: c })}
              label="Tylko na zdjęciu głównym oferty"
            />

            <div className="space-y-1.5 border-t border-primary/8 pt-4">
              <button
                type="button"
                disabled={applying || !wm.enabled}
                onClick={() => void applyToExisting()}
                className={buttonClass("secondary", "sm")}
              >
                {applying ? (
                  <Loader2 size={14} className="animate-spin" aria-hidden />
                ) : null}
                Zastosuj do istniejących zdjęć
              </button>
              <p className="text-[11px] text-foreground/45">
                Nowe zdjęcia dostają znak automatycznie. Najpierw zapisz
                ustawienia, potem użyj tego przycisku, by przerobić zdjęcia już
                wgrane.
              </p>
            </div>
          </div>

          <WatermarkPreview
            wm={wm}
            markUrl={wm.kind === "logo" ? logoUrl : watermarkImageUrl}
          />
        </div>
      </div>
    </div>
  );
}
