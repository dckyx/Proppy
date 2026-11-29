/** Szczegóły wybranej transakcji z RCN (panel obok mapy, po kliknięciu pinezki lub wiersza). */
"use client";

import { addressText } from "@/components/crm/market/TransactionsTable";
import { formatPrice } from "@/lib/crm/property-labels";
import {
  MARKET_LABELS,
  type CrmTransaction,
  type TransactionType,
} from "@/lib/crm/transactions";

const nf = new Intl.NumberFormat("pl-PL");

function ago(date: string | null): string | null {
  if (!date) return null;
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  const months = Math.max(
    0,
    (new Date().getFullYear() - d.getFullYear()) * 12 +
      new Date().getMonth() -
      d.getMonth(),
  );
  if (months < 1) return "w tym miesiącu";
  if (months < 12) return `${months} mies. temu`;
  const years = Math.floor(months / 12);
  return `${years} ${years === 1 ? "rok" : years < 5 ? "lata" : "lat"} temu`;
}

export function TransactionDetails({
  row,
  type,
  medianM2,
  address,
}: {
  row: CrmTransaction;
  type: TransactionType;
  medianM2: number | null;
  address: string | null | undefined;
}) {
  const diff =
    row.price_m2 != null && medianM2 && medianM2 > 0
      ? Math.round((row.price_m2! / medianM2 - 1) * 100)
      : null;
  const items: [string, string | null][] = [
    ["Data transakcji", row.date ? `${row.date}${ago(row.date) ? ` (${ago(row.date)})` : ""}` : null],
    ["Cena", formatPrice(row.price)],
    ["Cena za m²", row.price_m2 != null ? formatPrice(row.price_m2) : null],
    [
      type === "plot" ? "Powierzchnia" : type === "house" ? "Powierzchnia użytkowa" : "Metraż",
      row.area != null ? `${nf.format(row.area)} m²` : null,
    ],
    ...(type === "house"
      ? ([
          ["Powierzchnia działki", row.plot_area != null ? `${nf.format(Math.round(row.plot_area))} m²` : null],
        ] as [string, string | null][])
      : []),
    ...(type === "flat"
      ? ([
          ["Pokoje", row.rooms != null ? String(row.rooms) : null],
          ["Piętro", row.floor],
        ] as [string, string | null][])
      : []),
    ["Rynek", (row.market && MARKET_LABELS[row.market]) || null],
    ["Odległość od punktu", row.distance_m != null ? `${row.distance_m} m` : null],
  ];
  return (
    <div className="space-y-3">
      <div>
        <p className="text-base font-semibold text-foreground">
          {addressText(address)}
        </p>
        {diff != null ? (
          <p className="mt-0.5 text-xs text-foreground/55">
            {diff === 0
              ? "Cena za m² równa medianie okolicy"
              : `Cena za m² ${Math.abs(diff)}% ${diff > 0 ? "powyżej" : "poniżej"} mediany okolicy`}
          </p>
        ) : null}
      </div>
      <dl className="space-y-2.5 text-sm">
        {items.map(([label, value]) =>
          value ? (
            <div key={label} className="flex justify-between gap-3">
              <dt className="text-foreground/55">{label}</dt>
              <dd className="text-right font-medium tabular-nums text-foreground">{value}</dd>
            </div>
          ) : null,
        )}
      </dl>
    </div>
  );
}
