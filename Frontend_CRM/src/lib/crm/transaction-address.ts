/**
 * Adresy transakcji RCN bez adresu: ustalane po lokalizacji (geokodowanie odwrotne),
 * w formacie „Miasto, ulica numer”. Zapytania idą pojedynczo (limit Nominatim: 1/s),
 * najpierw dla zaznaczonej transakcji, potem po kolei dla widocznych wierszy.
 */
"use client";

import { useEffect, useState } from "react";
import type { CrmTransaction } from "@/lib/crm/transactions";

type Pos = { lat: number; lng: number };

/** null = nie udało się ustalić; brak wpisu = jeszcze nie sprawdzano. */
const cache = new Map<string, string | null>();
const key = (p: Pos) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Geo = { displayName?: string; city?: string; street?: string; buildingNumber?: string };

/** Miasto (albo wieś), ulica i numer: bez dzielnic, gmin i kodów. „Knyszyn, Obozowa 14”. */
export function formatAddress(geo: Geo): string | null {
  const parts = (geo.displayName ?? "").split(",").map((p) => p.trim()).filter(Boolean);
  const end = parts.findIndex((p) => /^(gmina|powiat|województwo)\b/i.test(p));
  const lead = (end === -1 ? parts : parts.slice(0, end)).filter((p) => !/^\d{2}-\d{3}$/.test(p));
  // Nominatim potrafi podać „gmina X” jako miasto dla przysiółków: wtedy bierzemy nazwę miejscowości z opisu.
  let place = geo.city ?? "";
  if (!place || /^(gmina|powiat)\b/i.test(place)) {
    place = lead.length > 0 ? lead[lead.length - 1] : "";
  }
  const street = geo.street ?? "";
  const number = geo.buildingNumber ?? "";
  if (!place && !street) return null;
  if (!street) return [place, number].filter(Boolean).join(" ");
  return [place, [street, number].filter(Boolean).join(" ")].filter(Boolean).join(", ");
}

/** Adres z RCN („Warszawa ulica Hoża 39”) w tym samym formacie co ustalone po lokalizacji. */
export function normalizeRcnAddress(address: string): string {
  return address.replace(/^(.+?)\s+ulica\s+(.+)$/i, "$1, $2");
}

export function useResolvedAddresses(
  rows: CrmTransaction[],
  selected: CrmTransaction | null,
) {
  const [, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const seen = new Set<string>();
    const todo: Pos[] = [];
    for (const r of [selected, ...rows]) {
      if (!r || r.address || !r.position) continue;
      const k = key(r.position);
      if (cache.has(k) || seen.has(k)) continue;
      seen.add(k);
      todo.push(r.position);
    }
    void (async () => {
      for (const pos of todo) {
        if (cancelled) return;
        const k = key(pos);
        if (cache.has(k)) continue;
        let value: string | null = null;
        try {
          const res = await fetch(`/api/public/geocode?lat=${pos.lat}&lng=${pos.lng}`, {
            cache: "no-store",
          });
          if (res.ok) value = formatAddress((await res.json()) as Geo);
          else if (res.status === 502 || res.status === 429) {
            await sleep(3000);
            continue; // przejściowy błąd: spróbujemy przy następnym renderze
          }
        } catch {
          /* adres to tylko dodatek, brak sieci nie jest błędem */
        }
        cache.set(k, value);
        if (!cancelled) setTick((t) => t + 1);
        await sleep(1100);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [rows, selected]);

  /** Adres z RCN, ustalony po lokalizacji, null (nie ustalono) albo undefined (jeszcze trwa). */
  return (row: CrmTransaction): string | null | undefined => {
    if (row.address) return normalizeRcnAddress(row.address);
    if (!row.position) return null;
    return cache.get(key(row.position));
  };
}
