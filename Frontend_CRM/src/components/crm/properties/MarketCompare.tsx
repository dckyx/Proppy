/** Porównanie ceny za m² oferty ze średnią rynkową w mieście (dane NBP). */
"use client";

import { useEffect, useState } from "react";
import { SectionCard } from "@/components/crm/ui";
import {
  getMarketPrices,
  lastPoint,
  MARKET_SERIES_LABELS,
  type MarketPrices,
  type MarketSeriesKey,
} from "@/lib/crm/market";

const fmt = (n: number) => `${Math.round(n).toLocaleString("pl-PL")} zł/m²`;
const ORDER: MarketSeriesKey[] = [
  "secondary_transaction",
  "primary_transaction",
  "secondary_offer",
  "primary_offer",
];

export function MarketCompare({
  city,
  price,
  area,
}: {
  city: string;
  price: number;
  area: number;
}) {
  const [data, setData] = useState<MarketPrices | null>(null);

  useEffect(() => {
    let alive = true;
    if (!city.trim()) return;
    getMarketPrices(city.trim())
      .then((d) => alive && setData(d))
      .catch(() => alive && setData(null));
    return () => {
      alive = false;
    };
  }, [city]);

  const own = area > 0 ? price / area : 0;
  const matches = data && data.city.toLowerCase() === city.trim().toLowerCase();
  const rows = matches
    ? ORDER.map((k) => ({ k, p: lastPoint(data.series[k]) })).filter(
        (r): r is { k: MarketSeriesKey; p: NonNullable<ReturnType<typeof lastPoint>> } =>
          r.p != null,
      )
    : [];
  if (!own || rows.length === 0) return null;

  return (
    <SectionCard
      title="Na tle rynku"
      subtitle={`${city}, średnie ceny za m²${data?.source ? ` (${data.source})` : ""}`}
    >
      <p className="mb-3 text-sm">
        Ta oferta:{" "}
        <strong className="font-heading tabular-nums">{fmt(own)}</strong>
      </p>
      <ul className="space-y-2 text-sm">
        {rows.map(({ k, p }) => {
          const diff = ((own - p.value) / p.value) * 100;
          return (
            <li key={k} className="flex items-center justify-between gap-3">
              <span className="text-foreground/70">
                {MARKET_SERIES_LABELS[k]}{" "}
                <span className="text-xs text-foreground/45">({p.label})</span>
              </span>
              <span className="flex items-baseline gap-2 tabular-nums">
                {fmt(p.value)}
                <span
                  className={[
                    "text-xs font-medium",
                    diff > 0 ? "text-amber-700" : "text-emerald-700",
                  ].join(" ")}
                >
                  {diff > 0 ? "+" : ""}
                  {diff.toFixed(1).replace(".", ",")}%
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}
