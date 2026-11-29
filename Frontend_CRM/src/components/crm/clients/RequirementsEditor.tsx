/**
 * Edytor wymagań klienta: typ, cena, metraż oraz lokalizacja.
 *
 * Lokalizację można zadać na dwa sposoby (jeden, drugi albo oba naraz):
 *  - lista nazwanych miejsc (miasto + opcjonalnie dzielnica),
 *  - kilka obszarów na mapie, każdy z własnym promieniem (suwak, w km).
 * Oferta pasuje, jeśli spełnia którykolwiek z nich.
 */
"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { AreasMap, type RequirementArea } from "@/components/crm/clients/AreasMap";
import { MapPin, Plus, X } from "@/components/crm/icons";
import { buttonClass, FormField, inputClass } from "@/components/crm/ui";
import { listProperties } from "@/lib/crm/properties";
import { PROPERTY_TYPE_LABELS } from "@/lib/crm/property-labels";
import type { PropertyType } from "@/types";

const MAX_AREAS = 10;
const DEFAULT_RADIUS_KM = 5;

export type RequirementLocation = { city: string; district: string };

export type RequirementsFormState = {
  property_type: PropertyType | "";
  price_min: string;
  price_max: string;
  area_min: string;
  area_max: string;
  areas: RequirementArea[];
  locations: RequirementLocation[];
};

type RequirementsEditorProps = {
  value: RequirementsFormState;
  onChange: (next: RequirementsFormState) => void;
  disabled?: boolean;
};

export function emptyRequirementsForm(
  defaults?: Partial<RequirementsFormState>,
): RequirementsFormState {
  return {
    property_type: "",
    price_min: "",
    price_max: "",
    area_min: "",
    area_max: "",
    areas: [],
    locations: [],
    ...defaults,
  };
}

function numOrNull(raw: string): number | null {
  const t = raw.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Payload pod PUT /clients/:id/requirements/ */
export function requirementsToPayload(form: RequirementsFormState) {
  return {
    property_type: form.property_type || null,
    price_min: numOrNull(form.price_min),
    price_max: numOrNull(form.price_max),
    area_min: numOrNull(form.area_min),
    area_max: numOrNull(form.area_max),
    areas: form.areas,
    locations: form.locations,
  };
}

const sameLocation = (a: RequirementLocation, b: RequirementLocation) =>
  a.city.trim().toLowerCase() === b.city.trim().toLowerCase() &&
  a.district.trim().toLowerCase() === b.district.trim().toLowerCase();

export function RequirementsEditor({
  value,
  onChange,
  disabled = false,
}: RequirementsEditorProps) {
  const patch = (partial: Partial<RequirementsFormState>) =>
    onChange({ ...value, ...partial });

  const [city, setCity] = useState("");
  const [district, setDistrict] = useState("");
  const [known, setKnown] = useState<Record<string, string[]>>({});

  // Podpowiedzi miast i dzielnic biorą się z ofert biura.
  useEffect(() => {
    void listProperties({})
      .then((r) => {
        const byCity: Record<string, Set<string>> = {};
        for (const p of r.results) {
          const c = p.location?.city?.trim();
          if (!c) continue;
          byCity[c] ??= new Set();
          if (p.location?.district) byCity[c].add(p.location.district.trim());
        }
        setKnown(
          Object.fromEntries(
            Object.entries(byCity).map(([c, d]) => [c, [...d].sort()]),
          ),
        );
      })
      .catch(() => setKnown({}));
  }, []);

  const cityOptions = useMemo(() => Object.keys(known).sort(), [known]);
  const districtOptions = useMemo(() => {
    const match = Object.keys(known).find(
      (c) => c.toLowerCase() === city.trim().toLowerCase(),
    );
    return match ? known[match] : [];
  }, [known, city]);

  function addLocation() {
    const next = { city: city.trim(), district: district.trim() };
    if (!next.city) return;
    if (!value.locations.some((l) => sameLocation(l, next))) {
      patch({ locations: [...value.locations, next] });
    }
    setCity("");
    setDistrict("");
  }

  function removeLocation(index: number) {
    patch({ locations: value.locations.filter((_, i) => i !== index) });
  }

  function onAddKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      addLocation();
    }
  }

  const latestRef = useRef(value);
  useEffect(() => {
    latestRef.current = value;
  }, [value]);
  const [selectedArea, setSelectedArea] = useState<number | null>(null);

  /** Klik na mapie: dodaje obszar, a nazwę miejsca ustala z mapy (miasto · dzielnica). */
  async function addArea(coords: { lat: number; lng: number }) {
    const index = value.areas.length;
    if (index >= MAX_AREAS) return;
    const area: RequirementArea = { ...coords, radius_km: DEFAULT_RADIUS_KM, label: "" };
    onChange({ ...value, areas: [...value.areas, area] });
    setSelectedArea(index);
    try {
      const res = await fetch(`/api/public/geocode?lat=${coords.lat}&lng=${coords.lng}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const geo = (await res.json()) as { city?: string; district?: string };
      const label = [geo.city, geo.district].filter(Boolean).join(" · ");
      // Podpowiadamy też miasto i dzielnicę w polach „Lokalizacje” (bez dodawania ich do listy).
      setCity((c) => c || geo.city || "");
      setDistrict((d) => d || geo.district || "");
      const latest = latestRef.current;
      onChange({
        ...latest,
        areas: latest.areas.map((a) =>
          a.lat === coords.lat && a.lng === coords.lng && !a.label ? { ...a, label } : a,
        ),
      });
    } catch {
      /* nazwa miejsca to tylko dodatek: obszar działa bez niej */
    }
  }

  function patchArea(index: number, partial: Partial<RequirementArea>) {
    patch({ areas: value.areas.map((a, i) => (i === index ? { ...a, ...partial } : a)) });
  }

  function removeArea(index: number) {
    patch({ areas: value.areas.filter((_, i) => i !== index) });
    setSelectedArea(null);
  }

  return (
    <div className="space-y-6 rounded-agency border border-primary/10 bg-background p-4 shadow-sm sm:p-5">
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-foreground">
          Czego szuka klient
        </h3>
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          <FormField label="Typ nieruchomości">
            <select
              className={inputClass}
              value={value.property_type}
              disabled={disabled}
              onChange={(e) =>
                patch({ property_type: e.target.value as PropertyType | "" })
              }
            >
              <option value="">Dowolny</option>
              {(Object.keys(PROPERTY_TYPE_LABELS) as PropertyType[]).map(
                (t) => (
                  <option key={t} value={t}>
                    {PROPERTY_TYPE_LABELS[t]}
                  </option>
                ),
              )}
            </select>
          </FormField>
          <FormField label="Cena od (PLN)">
            <input
              type="number"
              min={0}
              className={inputClass}
              value={value.price_min}
              disabled={disabled}
              onChange={(e) => patch({ price_min: e.target.value })}
            />
          </FormField>
          <FormField label="Cena do (PLN)">
            <input
              type="number"
              min={0}
              className={inputClass}
              value={value.price_max}
              disabled={disabled}
              onChange={(e) => patch({ price_max: e.target.value })}
            />
          </FormField>
          <FormField label="Metraż od (m²)">
            <input
              type="number"
              min={0}
              className={inputClass}
              value={value.area_min}
              disabled={disabled}
              onChange={(e) => patch({ area_min: e.target.value })}
            />
          </FormField>
          <FormField label="Metraż do (m²)">
            <input
              type="number"
              min={0}
              className={inputClass}
              value={value.area_max}
              disabled={disabled}
              onChange={(e) => patch({ area_max: e.target.value })}
            />
          </FormField>
        </div>
      </section>

      <section className="space-y-3 border-t border-primary/10 pt-5">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Lokalizacje</h3>
          <p className="mt-0.5 text-xs text-foreground/55">
            Dodaj miasta lub dzielnice, w których klient szuka. Oferta pasuje,
            gdy jest w którejś z nich albo w promieniu od pinezki poniżej. Bez
            dzielnicy obowiązuje całe miasto.
          </p>
        </div>

        {value.locations.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {value.locations.map((location, index) => (
              <li
                key={`${location.city}-${location.district}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 py-1 pl-3 pr-1.5 text-sm text-primary"
              >
                <MapPin size={13} strokeWidth={1.75} aria-hidden />
                <span className="font-medium">{location.city}</span>
                {location.district ? (
                  <span className="text-primary/70">· {location.district}</span>
                ) : (
                  <span className="text-primary/50">· całe miasto</span>
                )}
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => removeLocation(index)}
                  aria-label={`Usuń lokalizację ${location.city}`}
                  className="rounded-full p-1 text-primary/60 transition hover:bg-primary/15 hover:text-primary disabled:opacity-40"
                >
                  <X size={13} strokeWidth={2} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-md border border-dashed border-primary/20 px-3 py-2.5 text-xs text-foreground/50">
            Brak dodanych lokalizacji. Wyniki zależą tylko od obszaru na mapie
            (jeśli ustawiony).
          </p>
        )}

        <div className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <FormField label="Miasto">
            <input
              list="requirement-cities"
              value={city}
              disabled={disabled}
              onChange={(e) => setCity(e.target.value)}
              onKeyDown={onAddKeyDown}
              placeholder="np. Białystok"
              autoComplete="off"
              className={inputClass}
            />
          </FormField>
          <FormField label="Dzielnica (opcjonalnie)">
            <input
              list="requirement-districts"
              value={district}
              disabled={disabled || !city.trim()}
              onChange={(e) => setDistrict(e.target.value)}
              onKeyDown={onAddKeyDown}
              placeholder="np. Bojary"
              autoComplete="off"
              className={inputClass}
            />
          </FormField>
          <button
            type="button"
            disabled={disabled || !city.trim()}
            onClick={addLocation}
            className={`${buttonClass("secondary")} sm:mb-0`}
          >
            <Plus size={15} strokeWidth={1.75} aria-hidden />
            Dodaj
          </button>
        </div>

        <datalist id="requirement-cities">
          {cityOptions.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <datalist id="requirement-districts">
          {districtOptions.map((d) => (
            <option key={d} value={d} />
          ))}
        </datalist>
      </section>

      <section className="space-y-3 border-t border-primary/10 pt-5">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            Obszary na mapie{" "}
            <span className="font-normal text-foreground/45">(opcjonalnie)</span>
          </h3>
          <p className="mt-0.5 text-xs text-foreground/55">
            Kliknij mapę, aby dodać obszar. Możesz dodać kilka, każdy z własnym
            promieniem. Przydaje się, gdy klient nie szuka w konkretnej dzielnicy.
          </p>
        </div>

        <AreasMap
          areas={value.areas}
          selected={selectedArea}
          onAdd={(coords) => void addArea(coords)}
          onSelect={setSelectedArea}
          disabled={disabled || value.areas.length >= MAX_AREAS}
        />

        {value.areas.length > 0 ? (
          <ul className="space-y-2">
            {value.areas.map((area, index) => (
              <li
                key={`${area.lat}-${area.lng}`}
                className={[
                  "flex flex-wrap items-center gap-x-4 gap-y-2 rounded-agency border px-3 py-2",
                  index === selectedArea
                    ? "border-primary/50 bg-primary/[0.04]"
                    : "border-primary/10",
                ].join(" ")}
              >
                <button
                  type="button"
                  onClick={() => setSelectedArea(index)}
                  className="flex min-w-0 flex-1 basis-48 items-center gap-2 text-left"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-primary text-[11px] font-semibold text-primary">
                    {index + 1}
                  </span>
                  <span className="truncate text-sm font-medium text-foreground">
                    {area.label || `${area.lat.toFixed(3)}, ${area.lng.toFixed(3)}`}
                  </span>
                </button>
                <label className="flex flex-1 basis-56 items-center gap-3">
                  <input
                    type="range"
                    min={1}
                    max={100}
                    value={area.radius_km}
                    disabled={disabled}
                    onChange={(e) => patchArea(index, { radius_km: Number(e.target.value) })}
                    aria-label={`Promień obszaru ${index + 1} w kilometrach`}
                    className="h-1.5 w-full cursor-pointer accent-primary"
                  />
                  <span className="w-14 shrink-0 text-right text-sm font-semibold tabular-nums">
                    {area.radius_km} km
                  </span>
                </label>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => removeArea(index)}
                  aria-label={`Usuń obszar ${index + 1}`}
                  className="rounded-full p-1.5 text-foreground/50 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-40"
                >
                  <X size={14} strokeWidth={2} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-md border border-dashed border-primary/20 px-3 py-2.5 text-xs text-foreground/50">
            Brak obszarów na mapie.
          </p>
        )}
      </section>
    </div>
  );
}
