/**
 * Narzędzie „Ceny transakcyjne”: mapa + lista transakcji z rejestru RCN wokół wskazanego punktu.
 * Kafelki przełączają mieszkania / domy / działki, filtry zawężają metraż, piętro, pokoje i datę.
 */
"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { Building2, Home, TreePine } from "@/components/crm/icons";
import { AddressSearch } from "@/components/crm/properties/AddressSearch";
import { TransactionDetails } from "@/components/crm/market/TransactionDetails";
import { TransactionsTable } from "@/components/crm/market/TransactionsTable";
import {
  buttonClass,
  FilterBar,
  FilterSelect,
  inputClass,
  SectionCard,
  useToast,
} from "@/components/crm/ui";
import {
  applyFilters,
  EMPTY_FILTERS,
  hasActiveFilters,
  median,
  type TransactionFilters,
} from "@/lib/crm/transaction-filters";
import {
  getTransactions,
  type CrmTransaction,
  type TransactionsResult,
  type TransactionType,
} from "@/lib/crm/transactions";
import { useResolvedAddresses } from "@/lib/crm/transaction-address";
import { formatPrice } from "@/lib/crm/property-labels";

const TransactionsMap = dynamic(
  () => import("@/components/crm/market/TransactionsMap").then((m) => m.TransactionsMap),
  { ssr: false, loading: () => <div className="h-[26rem] animate-pulse rounded-agency bg-primary/[0.05]" /> },
);

const TYPES: { id: TransactionType; label: string; hint: string; icon: typeof Home }[] = [
  { id: "flat", label: "Mieszkania", hint: "Lokale mieszkalne", icon: Building2 },
  { id: "house", label: "Domy", hint: "Budynki mieszkalne", icon: Home },
  { id: "plot", label: "Działki", hint: "Grunty niezabudowane", icon: TreePine },
];

const PAGE_SIZE = 50;
const RADIUS_MIN = 20;
const RADIUS_MAX = 2000;

type Coords = { lat: number; lng: number };

export function TransactionsTool() {
  const { error } = useToast();
  const [type, setType] = useState<TransactionType>("flat");
  const [center, setCenter] = useState<Coords | null>(null);
  const [radius, setRadius] = useState(500);
  /** Wyszukiwanie uruchamia dopiero przycisk; do tego czasu zmiana punktu i promienia tylko podgląda okrąg. */
  const [search, setSearch] = useState<{ center: Coords; radius: number; type: TransactionType } | null>(null);
  const [data, setData] = useState<TransactionsResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState<TransactionFilters>(EMPTY_FILTERS);
  const [selected, setSelected] = useState<CrmTransaction | null>(null);
  const [shown, setShown] = useState(PAGE_SIZE);
  const seq = useRef(0);

  const [query, setQuery] = useState("");
  // Pobranie transakcji po kliknięciu „Szukaj transakcji w obszarze” (albo zmianie typu po wyszukiwaniu).
  useEffect(() => {
    if (!search) return;
    const run = ++seq.current;
    setLoading(true);
    setSelected(null);
    setShown(PAGE_SIZE);
    getTransactions({ ...search.center, type: search.type, radius: search.radius })
      .then((res) => {
        if (run === seq.current) setData(res);
      })
      .catch((e: unknown) => {
        if (run !== seq.current) return;
        setData(null);
        error("Ceny transakcyjne", e instanceof Error ? e.message : "Nie udało się pobrać danych.");
      })
      .finally(() => {
        if (run === seq.current) setLoading(false);
      });
  }, [search, error]);

  const rows = useMemo(
    () => (data ? applyFilters(data.results, filters, type) : []),
    [data, filters, type],
  );
  const visibleRows = useMemo(() => rows.slice(0, shown), [rows, shown]);
  const addressOf = useResolvedAddresses(visibleRows, selected);
  const med = useMemo(
    () => median(rows.flatMap((r) => (r.price_m2 != null ? [r.price_m2] : []))),
    [rows],
  );
  const medPrice = useMemo(() => median(rows.map((r) => r.price)), [rows]);

  function pickType(next: TransactionType) {
    setType(next);
    setFilters(EMPTY_FILTERS);
    if (search) setSearch({ ...search, type: next });
  }

  function runSearch() {
    if (center) setSearch({ center, radius, type });
  }

  function pickCoords(coords: Coords) {
    setCenter(coords);
  }

  function setFilter<K extends keyof TransactionFilters>(key: K, value: TransactionFilters[K]) {
    setFilters((f) => ({ ...f, [key]: value }));
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3" role="group" aria-label="Typ nieruchomości">
        {TYPES.map((t) => {
          const active = t.id === type;
          return (
            <button
              key={t.id}
              type="button"
              aria-pressed={active}
              onClick={() => pickType(t.id)}
              className={[
                "flex items-center gap-3 rounded-agency border p-4 text-left transition",
                active
                  ? "border-primary bg-primary text-background shadow-sm"
                  : "border-primary/15 bg-background hover:border-primary/40",
              ].join(" ")}
            >
              <t.icon size={22} strokeWidth={1.6} aria-hidden />
              <span>
                <span className="block text-sm font-semibold">{t.label}</span>
                <span className={["block text-xs", active ? "text-background/70" : "text-foreground/55"].join(" ")}>
                  {t.hint}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="layout-golden">
        <div className="space-y-3">
          <AddressSearch
            value={query}
            onChange={setQuery}
            onSelect={(item) => pickCoords({ lat: item.lat, lng: item.lng })}
            placeholder="np. ul. Marszałkowska 85, Warszawa albo sama miejscowość"
            help="Wpisz adres lub miejscowość albo kliknij punkt na mapie."
          />
          <TransactionsMap
            center={center}
            radius={radius}
            rows={rows}
            selected={selected}
            onPick={pickCoords}
            onSelect={setSelected}
          />
          <div className="flex flex-col gap-3 rounded-agency border border-primary/15 bg-background p-3 sm:flex-row sm:items-center">
            <label className="flex flex-1 items-center gap-3">
              <span className="shrink-0 text-xs font-semibold uppercase tracking-wide text-foreground/45">
                Promień
              </span>
              <input
                type="range"
                min={RADIUS_MIN}
                max={RADIUS_MAX}
                step={10}
                value={radius}
                onChange={(e) => setRadius(Number(e.target.value))}
                aria-label="Promień wyszukiwania w metrach"
                className="h-1.5 w-full cursor-pointer accent-primary"
              />
              <span className="w-16 shrink-0 text-right text-sm font-semibold tabular-nums">
                {radius} m
              </span>
            </label>
            <button
              type="button"
              onClick={runSearch}
              disabled={!center || loading}
              className={buttonClass("primary")}
            >
              Szukaj transakcji w obszarze
            </button>
          </div>
        </div>

        <SectionCard
          title={selected ? "Szczegóły transakcji" : "Podsumowanie"}
          action={
            selected ? (
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="text-xs font-medium text-primary underline-offset-2 hover:underline"
              >
                Podsumowanie
              </button>
            ) : undefined
          }
        >
          {selected ? (
            <TransactionDetails
              row={selected}
              type={type}
              medianM2={med}
              address={addressOf(selected)}
            />
          ) : !search ? (
            <p className="text-sm text-foreground/60">
              Wskaż punkt na mapie albo wpisz adres, ustaw promień suwakiem i kliknij
              „Szukaj transakcji w obszarze”.
            </p>
          ) : (
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-foreground/55">Transakcje (po filtrach)</dt>
                <dd className="font-semibold tabular-nums">{loading ? "…" : rows.length}</dd>
              </div>
              {loading || med != null ? (
                <div className="flex justify-between gap-2">
                  <dt className="text-foreground/55">Mediana ceny za m²</dt>
                  <dd className="font-semibold tabular-nums text-primary">
                    {loading || med == null ? "…" : formatPrice(med)}
                  </dd>
                </div>
              ) : null}
              <div className="flex justify-between gap-2">
                <dt className="text-foreground/55">Mediana ceny</dt>
                <dd className="font-semibold tabular-nums">
                  {loading || medPrice == null ? "-" : formatPrice(medPrice)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-foreground/55">Najnowsza transakcja</dt>
                <dd className="tabular-nums">{loading ? "…" : (rows[0]?.date ?? "-")}</dd>
              </div>
            </dl>
          )}
        </SectionCard>
      </div>

      <FilterBar
        resultCount={search ? rows.length : undefined}
        hasActiveFilters={hasActiveFilters(filters)}
        onReset={() => setFilters(EMPTY_FILTERS)}
      >
        <label className="block w-full shrink-0 sm:w-28">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-foreground/45">Metraż od (m²)</span>
          <input
            inputMode="numeric"
            value={filters.areaMin}
            onChange={(e) => setFilter("areaMin", e.target.value.replace(/\D/g, ""))}
            className={inputClass}
          />
        </label>
        <label className="block w-full shrink-0 sm:w-28">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-foreground/45">Metraż do (m²)</span>
          <input
            inputMode="numeric"
            value={filters.areaMax}
            onChange={(e) => setFilter("areaMax", e.target.value.replace(/\D/g, ""))}
            className={inputClass}
          />
        </label>
        {type === "flat" ? (
          <>
            <FilterSelect
              label="Pokoje"
              value={filters.rooms}
              allLabel="Dowolnie"
              onChange={(v) => setFilter("rooms", v)}
              options={[
                { value: "1", label: "1" },
                { value: "2", label: "2" },
                { value: "3", label: "3" },
                { value: "4", label: "4 i więcej" },
              ]}
            />
            <FilterSelect
              label="Piętro"
              value={filters.floor}
              allLabel="Dowolne"
              onChange={(v) => setFilter("floor", v as TransactionFilters["floor"])}
              options={[
                { value: "ground", label: "Parter" },
                { value: "low", label: "1–3" },
                { value: "high", label: "4 i wyżej" },
              ]}
            />
          </>
        ) : null}
        <FilterSelect
          label="Rynek"
          value={filters.market}
          allLabel="Wszystkie"
          onChange={(v) => setFilter("market", v as TransactionFilters["market"])}
          options={[
            { value: "primary", label: "Pierwotny" },
            { value: "secondary", label: "Wtórny" },
          ]}
        />
        <FilterSelect
          label="Data transakcji"
          value={filters.years}
          allLabel="Cały okres"
          onChange={(v) => setFilter("years", v)}
          options={[
            { value: "1", label: "Ostatni rok" },
            { value: "2", label: "Ostatnie 2 lata" },
            { value: "5", label: "Ostatnie 5 lat" },
          ]}
        />
      </FilterBar>

      {search ? (
        <div className="space-y-3">
          <TransactionsTable
            rows={visibleRows}
            addressOf={addressOf}
            type={type}
            loading={loading}
            selected={selected}
            onSelect={setSelected}
          />
          {rows.length > shown ? (
            <div className="text-center">
              <button
                type="button"
                onClick={() => setShown((n) => n + PAGE_SIZE)}
                className={buttonClass("secondary", "sm")}
              >
                Pokaż więcej ({rows.length - shown})
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
