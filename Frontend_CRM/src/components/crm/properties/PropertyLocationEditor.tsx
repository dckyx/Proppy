"use client";

/** Formularz lokalizacji oferty: wyszukiwarka adresu, mapa, widoczność na WWW. */

import { useCallback, useState } from "react";
import type { GeocodeResult } from "@/lib/site/geocode";
import { AddressSearch } from "@/components/crm/properties/AddressSearch";
import { LocationPinPicker } from "@/components/crm/properties/LocationPinPicker";
import { FormField, inputClass } from "@/components/crm/ui";

export type PropertyLocationValue = {
  city: string;
  district: string;
  street: string;
  building_number: string;
  lat: number | null;
  lng: number | null;
  show_exact_location: boolean;
  show_street: boolean;
  show_building_number: boolean;
};

type PropertyLocationEditorProps = {
  value: PropertyLocationValue;
  onChange: (next: PropertyLocationValue) => void;
  /** Mniejszy układ w kroku kreatora. */
  className?: string;
};

type SuggestItem = GeocodeResult;

export function PropertyLocationEditor({
  value,
  onChange,
  className = "",
}: PropertyLocationEditorProps) {
  const [query, setQuery] = useState("");
  const [hint, setHint] = useState<string | null>(null);

  const patch = useCallback(
    (partial: Partial<PropertyLocationValue>) => {
      onChange({ ...value, ...partial });
    },
    [onChange, value],
  );

  function applySuggestion(item: SuggestItem) {
    patch({
      city: item.city || value.city,
      district: item.district || "",
      street: item.street || "",
      building_number: item.buildingNumber || "",
      lat: item.lat,
      lng: item.lng,
    });
    setHint("Adres znaleziony na mapie. Możesz przesunąć pinezkę.");
  }

  async function onPinChange(coords: { lat: number; lng: number }) {
    try {
      const qs = new URLSearchParams({
        lat: String(coords.lat),
        lng: String(coords.lng),
      });
      const res = await fetch(`/api/public/geocode?${qs}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const geo = (await res.json()) as GeocodeResult;
        onChange({
          ...value,
          lat: coords.lat,
          lng: coords.lng,
          city: geo.city || value.city,
          district: geo.district ?? value.district,
          street: geo.street ?? value.street,
          building_number: geo.buildingNumber ?? value.building_number,
        });
        setQuery(geo.displayName);
        setHint("Uzupełniono adres z pinezki na mapie.");
        return;
      }
    } catch {
      /* pinezka i tak zapisana — tylko bez uzupełnienia adresu */
    }
    onChange({ ...value, lat: coords.lat, lng: coords.lng });
  }

  return (
    <div className={["space-y-4", className].join(" ")}>
      <AddressSearch
        value={query}
        onChange={(v) => {
          setQuery(v);
          setHint(null);
        }}
        onSelect={applySuggestion}
        hint={hint}
        help="Zacznij pisać (min. 3 znaki), potem wybierz podpowiedź, aby ustawić pinezkę."
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <FormField label="Miasto">
          <input
            value={value.city}
            onChange={(e) => patch({ city: e.target.value })}
            className={inputClass}
          />
        </FormField>
        <FormField label="Dzielnica">
          <input
            value={value.district}
            onChange={(e) => patch({ district: e.target.value })}
            className={inputClass}
          />
        </FormField>
        <FormField label="Ulica">
          <input
            value={value.street}
            onChange={(e) => patch({ street: e.target.value })}
            className={inputClass}
          />
        </FormField>
        <FormField label="Numer">
          <input
            value={value.building_number}
            onChange={(e) => patch({ building_number: e.target.value })}
            className={inputClass}
            placeholder="np. 12A"
          />
        </FormField>
      </div>

      <LocationPinPicker
        value={
          value.lat != null && value.lng != null
            ? { lat: value.lat, lng: value.lng }
            : null
        }
        onChange={(c) => void onPinChange(c)}
      />

      <fieldset className="space-y-2 rounded-agency border border-primary/10 bg-primary/[0.02] p-3">
        <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-foreground/50">
          Widoczność na ofercie publicznej
        </legend>
        <label className="flex items-start gap-2.5 text-sm text-foreground/80">
          <input
            type="checkbox"
            className="mt-1"
            checked={value.show_exact_location}
            onChange={(e) => patch({ show_exact_location: e.target.checked })}
          />
          <span>
            <span className="font-medium">Pokaż dokładną lokalizację</span>
            <span className="mt-0.5 block text-xs text-foreground/50">
              Pinezka na stronie biura wskazuje dokładny punkt. Bez zaznaczenia
              mapa pokazuje tylko okolicę.
            </span>
          </span>
        </label>
        <label className="flex items-start gap-2.5 text-sm text-foreground/80">
          <input
            type="checkbox"
            className="mt-1"
            checked={value.show_street}
            onChange={(e) => {
              const on = e.target.checked;
              patch({
                show_street: on,
                show_building_number: on ? value.show_building_number : false,
              });
            }}
          />
          <span>
            <span className="font-medium">Pokaż ulicę</span>
            <span className="mt-0.5 block text-xs text-foreground/50">
              Nazwa ulicy widoczna w opisie oferty.
            </span>
          </span>
        </label>
        <label
          className={[
            "flex items-start gap-2.5 text-sm",
            value.show_street ? "text-foreground/80" : "text-foreground/35",
          ].join(" ")}
        >
          <input
            type="checkbox"
            className="mt-1"
            disabled={!value.show_street}
            checked={value.show_street && value.show_building_number}
            onChange={(e) => patch({ show_building_number: e.target.checked })}
          />
          <span>
            <span className="font-medium">Pokaż numer nieruchomości</span>
            <span className="mt-0.5 block text-xs text-foreground/50">
              Numer budynku / lokalu (wymaga pokazania ulicy).
            </span>
          </span>
        </label>
      </fieldset>
    </div>
  );
}

export function locationToApiPayload(value: PropertyLocationValue) {
  return {
    city: value.city.trim(),
    district: value.district.trim() || null,
    street: value.street.trim() || null,
    building_number: value.building_number.trim() || null,
    coordinates:
      value.lat != null && value.lng != null
        ? {
            type: "Point" as const,
            coordinates: [value.lng, value.lat] as [number, number],
          }
        : null,
    show_exact_location: value.show_exact_location,
    show_street: value.show_street,
    show_building_number: value.show_building_number,
  };
}

export function emptyLocationValue(): PropertyLocationValue {
  return {
    city: "",
    district: "",
    street: "",
    building_number: "",
    lat: null,
    lng: null,
    show_exact_location: false,
    show_street: true,
    show_building_number: false,
  };
}
