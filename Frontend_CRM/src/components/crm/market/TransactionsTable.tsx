/** Tabela transakcji z RCN: od najnowszej, z kolumnami zależnymi od typu nieruchomości. */
"use client";

import { DataTable, type DataTableColumn } from "@/components/crm/ui";
import { MapPin } from "@/components/crm/icons";
import { formatPrice } from "@/lib/crm/property-labels";
import {
  MARKET_LABELS,
  type CrmTransaction,
  type TransactionType,
} from "@/lib/crm/transactions";

const nf = new Intl.NumberFormat("pl-PL");

export function addressText(value: string | null | undefined): string {
  if (value === undefined) return "Ustalanie adresu…";
  return value || "Nie ustalono adresu";
}

export function TransactionsTable({
  rows,
  type,
  loading,
  selected,
  onSelect,
  addressOf,
}: {
  rows: CrmTransaction[];
  type: TransactionType;
  loading: boolean;
  selected: CrmTransaction | null;
  onSelect: (row: CrmTransaction) => void;
  addressOf: (row: CrmTransaction) => string | null | undefined;
}) {
  const columns: DataTableColumn<CrmTransaction>[] = [
    {
      key: "address",
      header: "Adres",
      cell: (row) => (
        <div
          className={[
            "min-w-0 border-l-2 pl-2",
            row === selected ? "border-primary" : "border-transparent",
          ].join(" ")}
        >
          <p className="flex items-center gap-1 truncate text-sm font-medium text-foreground">
            {row.position ? (
              <MapPin size={12} strokeWidth={1.75} aria-hidden className="shrink-0 text-foreground/40" />
            ) : null}
            {addressText(addressOf(row))}
          </p>
          <p className="text-xs text-foreground/50">{row.date ?? "-"}</p>
        </div>
      ),
    },
    {
      key: "area",
      header: type === "plot" ? "Powierzchnia" : type === "house" ? "Pow. użytkowa" : "Metraż",
      cell: (row) => (
        <span className="tabular-nums">
          {row.area != null ? `${nf.format(row.area)} m²` : "-"}
        </span>
      ),
    },
    ...(type === "house"
      ? ([
          {
            key: "plot",
            header: "Działka",
            cell: (row) => (
              <span className="tabular-nums">
                {row.plot_area != null ? `${nf.format(Math.round(row.plot_area))} m²` : "-"}
              </span>
            ),
          },
        ] satisfies DataTableColumn<CrmTransaction>[])
      : []),
    ...(type === "flat"
      ? ([
          {
            key: "rooms",
            header: "Pokoje",
            cell: (row) => <span className="tabular-nums">{row.rooms ?? "-"}</span>,
          },
          {
            key: "floor",
            header: "Piętro",
            cell: (row) => <span>{row.floor ?? "-"}</span>,
          },
        ] satisfies DataTableColumn<CrmTransaction>[])
      : []),
    {
      key: "market",
      header: "Rynek",
      cell: (row) => <span>{(row.market && MARKET_LABELS[row.market]) || "-"}</span>,
    },
    {
      key: "price",
      header: "Cena",
      className: "text-right",
      cell: (row) => <span className="tabular-nums">{formatPrice(row.price)}</span>,
    },
    {
      key: "price_m2",
      header: "Cena za m²",
      className: "text-right",
      cell: (row) => (
        <span className="font-semibold tabular-nums text-primary">
          {row.price_m2 != null ? formatPrice(row.price_m2) : "-"}
        </span>
      ),
    },
    {
      key: "distance",
      header: "Odległość",
      className: "text-right",
      cell: (row) => (
        <span className="tabular-nums text-foreground/60">
          {row.distance_m != null ? `${row.distance_m} m` : "-"}
        </span>
      ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={rows}
      loading={loading}
      rowKey={(row) => `${row.date}-${row.address}-${row.price}-${row.area}`}
      emptyTitle="Brak transakcji"
      emptyDescription="W tym promieniu rejestr RCN nie ma wiarygodnych transakcji. Zwiększ promień albo zmień filtry."
      onRowClick={onSelect}
    />
  );
}
