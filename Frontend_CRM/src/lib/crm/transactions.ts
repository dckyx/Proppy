/** Transakcje z rejestru RCN wokół punktu na mapie */
import { crmFetch } from "@/lib/crm/http";

export type TransactionType = "flat" | "house" | "plot";

export type CrmTransaction = {
  date: string | null;
  address: string | null;
  price: number;
  area: number | null;
  plot_area: number | null;
  price_m2: number | null;
  floor: string | null;
  rooms: number | null;
  market: string | null;
  distance_m: number | null;
  position: { lat: number; lng: number } | null;
};

export type TransactionsResult = {
  layer: string;
  radius_m: number;
  count: number;
  removed_outliers: number;
  median_m2: number | null;
  results: CrmTransaction[];
};

export function getTransactions(params: {
  lat: number;
  lng: number;
  type: TransactionType;
  radius: number;
}) {
  return crmFetch<TransactionsResult>("market/transactions", {
    searchParams: params,
  });
}

export const MARKET_LABELS: Record<string, string> = {
  rynekPierwotny: "Pierwotny",
  rynekWtorny: "Wtórny",
};
