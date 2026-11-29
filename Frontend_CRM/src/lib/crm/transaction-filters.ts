/**
 * Filtry listy transakcji (po stronie przeglądarki: dane są już pobrane z RCN).
 */
import type { CrmTransaction, TransactionType } from "@/lib/crm/transactions";

export type TransactionFilters = {
  areaMin: string;
  areaMax: string;
  /** Pokoje (mieszkania): "" = dowolnie, "4" = 4 i więcej. */
  rooms: string;
  /** Piętro (mieszkania): "" | "ground" | "low" (1-3) | "high" (4+). */
  floor: "" | "ground" | "low" | "high";
  market: "" | "primary" | "secondary";
  /** Najstarsza data w latach wstecz; "" = bez limitu. */
  years: string;
};

export const EMPTY_FILTERS: TransactionFilters = {
  areaMin: "",
  areaMax: "",
  rooms: "",
  floor: "",
  market: "",
  years: "",
};

export function floorNumber(floor: string | null): number | null {
  if (!floor) return null;
  if (floor.toLowerCase() === "parter") return 0;
  const n = Number.parseInt(floor, 10);
  return Number.isFinite(n) ? n : null;
}

export function hasActiveFilters(f: TransactionFilters): boolean {
  return Object.values(f).some((v) => v !== "");
}

export function applyFilters(
  rows: CrmTransaction[],
  f: TransactionFilters,
  type: TransactionType,
): CrmTransaction[] {
  const min = f.areaMin ? Number(f.areaMin) : null;
  const max = f.areaMax ? Number(f.areaMax) : null;
  const since = f.years
    ? new Date(new Date().setFullYear(new Date().getFullYear() - Number(f.years)))
    : null;
  return rows.filter((r) => {
    if (min != null && (r.area == null || r.area < min)) return false;
    if (max != null && (r.area == null || r.area > max)) return false;
    if (f.market === "primary" && r.market !== "rynekPierwotny") return false;
    if (f.market === "secondary" && r.market !== "rynekWtorny") return false;
    if (since && (!r.date || new Date(r.date) < since)) return false;
    if (type === "flat") {
      if (f.rooms) {
        const need = Number(f.rooms);
        if (r.rooms == null) return false;
        if (f.rooms === "4" ? r.rooms < 4 : r.rooms !== need) return false;
      }
      if (f.floor) {
        const n = floorNumber(r.floor);
        if (n == null) return false;
        if (f.floor === "ground" && n !== 0) return false;
        if (f.floor === "low" && (n < 1 || n > 3)) return false;
        if (f.floor === "high" && n < 4) return false;
      }
    }
    return true;
  });
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
