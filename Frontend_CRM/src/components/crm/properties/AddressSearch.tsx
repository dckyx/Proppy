"use client";

/**
 * Wyszukiwarka adresu z podpowiedziami (Nominatim przez /api/public/geocode).
 * Wspólna dla edytora lokalizacji oferty i narzędzia „Ceny transakcyjne”.
 */

import { useEffect, useId, useRef, useState } from "react";
import { inputClass } from "@/components/crm/ui";
import type { GeocodeResult } from "@/lib/site/geocode";

type AddressSearchProps = {
  value: string;
  onChange: (value: string) => void;
  /** Wybrana podpowiedź; pole tekstu ustawiane jest na jej pełny opis. */
  onSelect: (item: GeocodeResult) => void;
  label?: string;
  placeholder?: string;
  /** Zielona informacja pod polem (np. „Adres znaleziony na mapie”). */
  hint?: string | null;
  /** Szary tekst pomocniczy, gdy nie ma `hint`. */
  help?: string;
};

export function AddressSearch({
  value,
  onChange,
  onSelect,
  label = "Szukaj adresu",
  placeholder = "np. ul. Marszałkowska 1, Warszawa",
  hint = null,
  help = "Zacznij pisać (min. 3 znaki), potem wybierz podpowiedź.",
}: AddressSearchProps) {
  const listId = useId();
  const [suggestions, setSuggestions] = useState<GeocodeResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const blurTimer = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  /** Tekst ustawiony przez wybór podpowiedzi: nie szukamy podpowiedzi do niego ponownie. */
  const pickedRef = useRef<string | null>(null);

  useEffect(() => {
    const q = value.trim();
    if (q.length < 3 || q === pickedRef.current) {
      setSuggestions([]);
      setLoading(false);
      return;
    }
    const t = window.setTimeout(() => {
      abortRef.current?.abort();
      const ac = new AbortController();
      abortRef.current = ac;
      setLoading(true);
      const qs = new URLSearchParams({ q, suggest: "1", limit: "6" });
      void fetch(`/api/public/geocode?${qs}`, {
        signal: ac.signal,
        cache: "no-store",
      })
        .then(async (res) => {
          if (!res.ok) {
            setSuggestions([]);
            return;
          }
          const data = (await res.json()) as { results?: GeocodeResult[] };
          setSuggestions(data.results ?? []);
          setOpen(true);
        })
        .catch((err: unknown) => {
          if (err instanceof DOMException && err.name === "AbortError") return;
          setSuggestions([]);
        })
        .finally(() => setLoading(false));
    }, 320);
    return () => {
      window.clearTimeout(t);
      abortRef.current?.abort();
    };
  }, [value]);

  function pick(item: GeocodeResult) {
    pickedRef.current = item.displayName.trim();
    setSuggestions([]);
    setOpen(false);
    onChange(item.displayName);
    onSelect(item);
  }

  return (
    <div className="relative">
      <label className="block text-xs font-medium text-foreground/65">
        {label}
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => {
            if (suggestions.length) setOpen(true);
          }}
          onBlur={() => {
            blurTimer.current = window.setTimeout(() => setOpen(false), 160);
          }}
          placeholder={placeholder}
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          className={inputClass}
        />
      </label>
      {loading ? (
        <p className="mt-1 text-[11px] text-foreground/45">Szukam…</p>
      ) : null}
      {open && suggestions.length > 0 ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-[1000] mt-1 max-h-56 w-full overflow-auto rounded-md border border-primary/15 bg-background shadow-lg"
        >
          {suggestions.map((item, idx) => (
            <li
              key={`${item.lat}-${item.lng}-${idx}`}
              role="option"
              aria-selected={false}
            >
              <button
                type="button"
                className="block w-full px-3 py-2 text-left text-sm text-foreground hover:bg-primary/[0.06]"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(item)}
              >
                <span className="font-medium">{item.displayName}</span>
                {(item.street || item.city) && (
                  <span className="mt-0.5 block text-xs text-foreground/50">
                    {[item.street, item.buildingNumber, item.city]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {hint ? (
        <p className="mt-1 text-[11px] text-emerald-800/80">{hint}</p>
      ) : (
        <p className="mt-1 text-[11px] text-foreground/45">{help}</p>
      )}
    </div>
  );
}
