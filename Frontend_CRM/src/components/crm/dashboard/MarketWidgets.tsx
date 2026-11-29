/** Widżet pulpitu: trend średnich cen za m² w mieście (dane NBP wprowadzane przez platformę). */
"use client";

import { useEffect, useMemo, useState } from "react";
import {
  getMarketPrices,
  lastPoint,
  MARKET_SERIES_LABELS,
  yoyChange,
  type MarketPrices,
  type MarketSeriesKey,
} from "@/lib/crm/market";
import { Legend, Lines, SERIES } from "./charts";
import { PanelError, PanelLoading } from "./asyncState";
import { WidgetEmpty, WidgetShell } from "./widgetShared";

type WidgetProps = { editing?: boolean; onRemove?: () => void };

const CITY_KEY = "proppy-market-city";
const fmtZl = (n: number) => `${Math.round(n).toLocaleString("pl-PL")} zł`;

export function MarketTrendWidget({ editing, onRemove }: WidgetProps) {
  const [data, setData] = useState<MarketPrices | null>(null);
  const [failed, setFailed] = useState(false);
  const [city, setCity] = useState<string>("");

  useEffect(() => {
    let alive = true;
    const saved = localStorage.getItem(CITY_KEY) || undefined;
    getMarketPrices(city || saved)
      .then((d) => {
        if (!alive) return;
        setData(d);
        setFailed(false);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [city]);

  const keys = useMemo(
    () => (Object.keys(data?.series ?? {}) as MarketSeriesKey[]),
    [data],
  );

  const chart = useMemo(() => {
    if (!data) return null;
    const labels = [
      ...new Set(keys.flatMap((k) => data.series[k]!.map((p) => p.label))),
    ].sort((a, b) => a.localeCompare(b));
    return {
      labels,
      series: keys.map((k, i) => ({
        name: MARKET_SERIES_LABELS[k],
        color: SERIES[i % SERIES.length],
        values: labels.map(
          (l) => data.series[k]!.find((p) => p.label === l)?.value ?? null,
        ),
      })),
    };
  }, [data, keys]);

  const main = keys[0] ? data?.series[keys[0]] : undefined;
  const last = lastPoint(main);
  const yoy = yoyChange(main);

  return (
    <WidgetShell
      title="Trend cen za m²"
      subtitle={data?.source ? `Źródło: ${data.source}` : "Dane rynkowe"}
      editing={editing}
      onRemove={onRemove}
    >
      {failed ? (
        <PanelError message="Nie udało się pobrać danych rynkowych." />
      ) : !data ? (
        <PanelLoading />
      ) : data.cities.length === 0 || !chart || chart.labels.length < 2 ? (
        <WidgetEmpty title="Brak danych rynkowych" />
      ) : (
        <div className="flex h-full min-h-0 flex-col gap-2 p-3 sm:p-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              {last ? (
                <p className="font-heading text-xl font-semibold tabular-nums text-foreground">
                  {fmtZl(last.value)}
                  <span className="ml-1.5 text-xs font-normal text-foreground/50">
                    {last.label}
                  </span>
                </p>
              ) : null}
              {yoy != null ? (
                <p
                  className={[
                    "text-xs font-medium tabular-nums",
                    yoy >= 0 ? "text-emerald-700" : "text-red-700",
                  ].join(" ")}
                >
                  {yoy >= 0 ? "+" : ""}
                  {yoy.toFixed(1).replace(".", ",")}% r/r
                </p>
              ) : null}
            </div>
            <select
              value={data.city}
              aria-label="Miasto"
              onChange={(e) => {
                localStorage.setItem(CITY_KEY, e.target.value);
                setCity(e.target.value);
              }}
              className="rounded-md border border-primary/15 bg-background px-2 py-1 text-xs"
            >
              {data.cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="min-h-0 flex-1">
            <Lines labels={chart.labels} series={chart.series} format={fmtZl} />
          </div>
          <Legend
            items={chart.series.map((s) => ({ label: s.name, color: s.color }))}
          />
        </div>
      )}
    </WidgetShell>
  );
}
