/**
 * Preferencje pulpitu CRM — katalog ze stałymi rozmiarami, pozycja na siatce 4×N.
 */

import { crmFetch } from "@/lib/crm/http";

export type DashboardWidgetId =
  | "stats_kpis"
  | "appointments_today"
  | "open_tasks"
  | "new_leads"
  | "matches_summary"
  | "quick_actions"
  | "properties_status"
  | "week_appointments"
  | "office_properties"
  | "office_leads"
  | "office_activity"
  | "office_contracts"
  | "office_agents"
  | "office_prices"
  | "market_prices";

export type DashboardWidgetSize =
  "1x1" | "1x2" | "2x2" | "2x3" | "2x4" | "4x2" | "4x3" | "4x4";

export type DashboardWidgetItem = {
  id: DashboardWidgetId;
  size: DashboardWidgetSize;
  x: number;
  y: number;
};

type DashboardWidgetMeta = {
  id: DashboardWidgetId;
  title: string;
  description: string;
  /** Stały rozmiar widżetu na siatce */
  size: DashboardWidgetSize;
  /** Statystyki biura: dostępne tylko dla administratora. */
  admin?: boolean;
  /** Kategoria w oknie dodawania widżetów. */
  group: DashboardWidgetGroup;
};

export type DashboardWidgetGroup =
  "Przegląd" | "Kalendarz i zadania" | "Klienci i oferty" | "Statystyki biura";

/** Kolejność kategorii w oknie dodawania widżetów. */
export const DASHBOARD_GROUPS: DashboardWidgetGroup[] = [
  "Przegląd",
  "Kalendarz i zadania",
  "Klienci i oferty",
  "Statystyki biura",
];

export const GRID_COLS = 4;

const DASHBOARD_SIZES: {
  id: DashboardWidgetSize;
  label: string;
  cols: number;
  rows: number;
}[] = [
  { id: "1x1", label: "1×1", cols: 1, rows: 1 },
  { id: "1x2", label: "1×2", cols: 1, rows: 2 },
  { id: "2x2", label: "2×2", cols: 2, rows: 2 },
  { id: "2x3", label: "2×3", cols: 2, rows: 3 },
  { id: "2x4", label: "2×4", cols: 2, rows: 4 },
  { id: "4x2", label: "4×2", cols: 4, rows: 2 },
  { id: "4x3", label: "4×3", cols: 4, rows: 3 },
  { id: "4x4", label: "4×4", cols: 4, rows: 4 },
];

export const DASHBOARD_CATALOG: DashboardWidgetMeta[] = [
  {
    id: "stats_kpis",
    title: "Wskaźniki",
    description: "Oferty, leady, spotkania, dopasowania",
    size: "4x2",
    group: "Przegląd",
  },
  {
    id: "appointments_today",
    title: "Spotkania dziś",
    description: "Harmonogram na dziś",
    size: "2x3",
    group: "Kalendarz i zadania",
  },
  {
    id: "open_tasks",
    title: "Zadania otwarte",
    description: "Niedomknięte zadania",
    size: "2x3",
    group: "Kalendarz i zadania",
  },
  {
    id: "new_leads",
    title: "Nowe leady",
    description: "Zgłoszenia ze strony",
    size: "2x3",
    group: "Klienci i oferty",
  },
  {
    id: "matches_summary",
    title: "Dopasowania",
    description: "Skrzynka dopasowań",
    size: "2x2",
    group: "Klienci i oferty",
  },
  {
    id: "quick_actions",
    title: "Szybkie akcje",
    description: "Skróty do najczęstszych ekranów",
    size: "2x2",
    group: "Przegląd",
  },
  {
    id: "properties_status",
    title: "Oferty wg statusu",
    description: "Rozkład statusów ofert",
    size: "2x3",
    group: "Klienci i oferty",
  },
  {
    id: "week_appointments",
    title: "Tydzień naprzód",
    description: "Spotkania w ciągu 7 dni",
    size: "4x3",
    group: "Kalendarz i zadania",
  },
  {
    id: "office_properties",
    title: "Statystyki biura: oferty",
    description: "Wykres ofert wg statusu, sprzedaż i wynajem",
    size: "2x3",
    group: "Statystyki biura",
    admin: true,
  },
  {
    id: "office_leads",
    title: "Statystyki biura: leady",
    description: "Wykres leadów wg etapu",
    size: "2x3",
    group: "Statystyki biura",
    admin: true,
  },
  {
    id: "office_activity",
    title: "Statystyki biura: aktywność",
    description: "Oględziny i spotkania w ostatnich 8 tygodniach",
    size: "4x3",
    group: "Statystyki biura",
    admin: true,
  },
  {
    id: "office_contracts",
    title: "Statystyki biura: umowy",
    description: "Nowe umowy pośrednictwa w ostatnich 6 miesiącach",
    size: "2x3",
    group: "Statystyki biura",
    admin: true,
  },
  {
    id: "office_agents",
    title: "Statystyki biura: obciążenie agentów",
    description: "Oferty i klienci przypisani do agentów",
    size: "2x3",
    group: "Statystyki biura",
    admin: true,
  },
  {
    id: "office_prices",
    title: "Statystyki biura: ceny za m²",
    description: "Średnia cena m² ofert sprzedaży wg typu",
    size: "2x3",
    group: "Statystyki biura",
    admin: true,
  },
  {
    id: "market_prices",
    title: "Trend cen za m² (rynek)",
    description: "Średnie ceny w mieście z raportów NBP, wykres kwartalny",
    size: "2x3",
    group: "Klienci i oferty",
  },
];

export const DEFAULT_DASHBOARD_LAYOUT: DashboardWidgetItem[] = [
  { id: "stats_kpis", size: "4x2", x: 0, y: 0 },
  { id: "appointments_today", size: "2x3", x: 0, y: 2 },
  { id: "open_tasks", size: "2x3", x: 2, y: 2 },
  { id: "new_leads", size: "2x3", x: 0, y: 5 },
  { id: "matches_summary", size: "2x2", x: 2, y: 5 },
];

const ID_SET = new Set(DASHBOARD_CATALOG.map((w) => w.id));

export function widgetMeta(id: string): DashboardWidgetMeta | undefined {
  return DASHBOARD_CATALOG.find((w) => w.id === id);
}

function sizeMeta(size: DashboardWidgetSize) {
  return DASHBOARD_SIZES.find((s) => s.id === size)!;
}

export function sizeToWh(size: DashboardWidgetSize): { w: number; h: number } {
  const m = sizeMeta(size);
  return { w: m.cols, h: m.rows };
}

export function fixedSize(id: DashboardWidgetId): DashboardWidgetSize {
  return widgetMeta(id)!.size;
}

/** Pakowanie bez kolizji (gdy brak x/y z API). */
function packLayout(
  items: Array<{ id: DashboardWidgetId; size: DashboardWidgetSize }>,
): DashboardWidgetItem[] {
  const occupied: boolean[][] = [];
  function ensureRows(n: number) {
    while (occupied.length < n) {
      occupied.push(Array.from({ length: GRID_COLS }, () => false));
    }
  }
  function fits(x: number, y: number, w: number, h: number) {
    if (x + w > GRID_COLS) return false;
    ensureRows(y + h);
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) {
        if (occupied[yy]![xx]) return false;
      }
    }
    return true;
  }
  function mark(x: number, y: number, w: number, h: number) {
    ensureRows(y + h);
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) {
        occupied[yy]![xx] = true;
      }
    }
  }

  const out: DashboardWidgetItem[] = [];
  for (const item of items) {
    const { w, h } = sizeToWh(item.size);
    let placed = false;
    for (let y = 0; y < 40 && !placed; y++) {
      for (let x = 0; x <= GRID_COLS - w && !placed; x++) {
        if (fits(x, y, w, h)) {
          mark(x, y, w, h);
          out.push({ id: item.id, size: item.size, x, y });
          placed = true;
        }
      }
    }
    if (!placed) {
      const y = occupied.length;
      mark(0, y, Math.min(w, GRID_COLS), h);
      out.push({ id: item.id, size: item.size, x: 0, y });
    }
  }
  return out;
}

type LayoutResponse = {
  widgets: Array<
    string | { id: string; size?: string; x?: number; y?: number }
  >;
  available: string[];
};

function normalizeLayout(
  raw: LayoutResponse["widgets"] | null | undefined,
): DashboardWidgetItem[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_DASHBOARD_LAYOUT.map((w) => ({ ...w }));
  }

  const seen = new Set<string>();
  const partial: Array<{
    id: DashboardWidgetId;
    size: DashboardWidgetSize;
    x?: number;
    y?: number;
  }> = [];

  for (const item of raw) {
    let id: string;
    let x: number | undefined;
    let y: number | undefined;
    if (typeof item === "string") {
      id = item;
    } else if (
      item &&
      typeof item === "object" &&
      typeof item.id === "string"
    ) {
      id = item.id;
      x = typeof item.x === "number" ? item.x : undefined;
      y = typeof item.y === "number" ? item.y : undefined;
    } else {
      continue;
    }
    if (!ID_SET.has(id as DashboardWidgetId) || seen.has(id)) continue;
    seen.add(id);
    const wid = id as DashboardWidgetId;
    partial.push({ id: wid, size: fixedSize(wid), x, y });
  }

  if (!partial.length) {
    return DEFAULT_DASHBOARD_LAYOUT.map((w) => ({ ...w }));
  }

  const allHavePos = partial.every(
    (p) => typeof p.x === "number" && typeof p.y === "number",
  );
  if (allHavePos) {
    const placed = partial.map((p) => ({
      id: p.id,
      size: p.size,
      x: Math.max(0, Math.min(GRID_COLS - 1, p.x!)),
      y: Math.max(0, p.y!),
    }));
    return layoutCollides(placed) ? packLayout(placed) : placed;
  }
  return packLayout(partial);
}

function layoutCollides(items: DashboardWidgetItem[]): boolean {
  const cells = new Set<string>();
  for (const item of items) {
    const { w, h } = sizeToWh(item.size);
    if (item.x + w > GRID_COLS) return true;
    for (let yy = item.y; yy < item.y + h; yy++) {
      for (let xx = item.x; xx < item.x + w; xx++) {
        const key = `${xx},${yy}`;
        if (cells.has(key)) return true;
        cells.add(key);
      }
    }
  }
  return false;
}

export async function getDashboardLayout(): Promise<DashboardWidgetItem[]> {
  const data = await crmFetch<LayoutResponse>("dashboard/layout");
  return normalizeLayout(data.widgets);
}

export async function saveDashboardLayout(
  widgets: DashboardWidgetItem[],
): Promise<DashboardWidgetItem[]> {
  const payload = widgets.map((w) => ({
    id: w.id,
    size: fixedSize(w.id),
    x: w.x,
    y: w.y,
  }));
  const data = await crmFetch<LayoutResponse>("dashboard/layout", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ widgets: payload }),
  });
  return normalizeLayout(data.widgets);
}

/* ——— Insights (ranking / hot / grafik) ——— */

export type RankingPeriod = "week" | "month";
export type RankingMetric = "sold" | "clients" | "listings";

export type RankingRow = {
  rank: number;
  agent_id: number;
  name: string;
  photo_url: string | null;
  role: string;
  /** Wartość wybranej statystyki */
  value: number;
  stats: {
    sold: number;
    clients: number;
    listings: number;
  };
};

type RankingResponse = {
  period: RankingPeriod;
  metric: RankingMetric;
  listings_mode?: "contracts" | "portfolio";
  from: string;
  to: string;
  ranking: RankingRow[];
};

export type HotOffer = {
  id: number;
  title: string;
  price: number;
  currency: string;
  city: string;
  status: string;
  property_type: string;
  transaction_type: string;
  image_url: string | null;
  agent_id: number;
  agent_name: string;
  heat: number;
  metrics: { leads: number; viewings: number; appointments: number };
};

type HotOffersResponse = {
  scope: "office" | "mine";
  offers: HotOffer[];
};

export type ScheduleAppointment = {
  id: number;
  start_time: string;
  end_time: string;
  meeting_type: string;
  status: string;
  client_name: string;
  property_title: string;
};

export type ScheduleWorkSlot = {
  id: number | null;
  agent_id: number;
  weekday: number;
  start_time: string;
  end_time: string;
  is_duty: boolean;
  label: string;
  is_default?: boolean;
};

export type ScheduleAgent = {
  agent_id: number;
  name: string;
  photo_url: string | null;
  role: string;
  work_slots: ScheduleWorkSlot[];
  appointments: ScheduleAppointment[];
};

export type ScheduleResponse = {
  from: string;
  to: string;
  scope: "office" | "mine";
  agents: ScheduleAgent[];
};

export async function getDashboardRanking(
  period: RankingPeriod = "week",
  metric: RankingMetric = "sold",
): Promise<RankingResponse> {
  return crmFetch<RankingResponse>(
    `dashboard/ranking?period=${period}&metric=${metric}`,
  );
}

export async function getDashboardHotOffers(): Promise<HotOffersResponse> {
  return crmFetch<HotOffersResponse>("dashboard/hot-offers");
}

export async function getDashboardSchedule(params?: {
  from?: string;
  to?: string;
}): Promise<ScheduleResponse> {
  const q = new URLSearchParams();
  if (params?.from) q.set("from", params.from);
  if (params?.to) q.set("to", params.to);
  const suffix = q.toString() ? `?${q}` : "";
  return crmFetch<ScheduleResponse>(`dashboard/schedule${suffix}`);
}

/* ——— Statystyki biura (administrator) ——— */

export type OfficeStats = {
  properties_by_status: Record<string, number>;
  properties_by_transaction: Record<string, number>;
  leads_by_status: Record<string, number>;
  activity_by_week: {
    week_start: string;
    viewings: number;
    appointments: number;
  }[];
  contracts_by_month: { month: string; contracts: number }[];
  agents_load: { id: number; name: string; offers: number; clients: number }[];
  price_per_m2: { property_type: string; avg: number; count: number }[];
};

let officeStatsCache: { at: number; promise: Promise<OfficeStats> } | null =
  null;

/** Jedno żądanie na kilka widżetów (krótki cache, żeby nie pytać serwera sześć razy). */
export function getOfficeStats(force = false): Promise<OfficeStats> {
  const now = Date.now();
  if (!force && officeStatsCache && now - officeStatsCache.at < 20_000) {
    return officeStatsCache.promise;
  }
  const promise = crmFetch<OfficeStats>("dashboard/office-stats");
  officeStatsCache = { at: now, promise };
  promise.catch(() => {
    if (officeStatsCache?.promise === promise) officeStatsCache = null;
  });
  return promise;
}
