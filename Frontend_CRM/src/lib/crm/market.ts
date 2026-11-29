import { crmFetch } from "@/lib/crm/http";

export type MarketPoint = {
  year: number;
  quarter: number;
  label: string;
  value: number;
};

export type MarketSeriesKey =
  | "primary_offer"
  | "primary_transaction"
  | "secondary_offer"
  | "secondary_transaction";

export type MarketPrices = {
  cities: string[];
  city: string;
  source: string | null;
  series: Partial<Record<MarketSeriesKey, MarketPoint[]>>;
};

export const MARKET_SERIES_LABELS: Record<MarketSeriesKey, string> = {
  primary_offer: "Pierwotny, ofertowe",
  primary_transaction: "Pierwotny, transakcyjne",
  secondary_offer: "Wtórny, ofertowe",
  secondary_transaction: "Wtórny, transakcyjne",
};

export function getMarketPrices(city?: string): Promise<MarketPrices> {
  return crmFetch<MarketPrices>("market/prices", {
    searchParams: { city: city || undefined },
  });
}

/** Ostatni punkt serii (najnowszy kwartał) albo null. */
export function lastPoint(points?: MarketPoint[]): MarketPoint | null {
  return points && points.length ? points[points.length - 1] : null;
}

/** Zmiana r/r w procentach (porównanie z tym samym kwartałem rok wcześniej). */
export function yoyChange(points?: MarketPoint[]): number | null {
  const last = lastPoint(points);
  if (!last || !points) return null;
  const prev = points.find(
    (p) => p.year === last.year - 1 && p.quarter === last.quarter,
  );
  return prev ? ((last.value - prev.value) / prev.value) * 100 : null;
}
