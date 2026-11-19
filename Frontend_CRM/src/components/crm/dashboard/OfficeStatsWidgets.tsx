/**
 * Statystyki biura: wykresy dla administratora (dane z jednego endpointu).
 */
"use client";

import { useEffect, useState } from "react";
import { getOfficeStats, type OfficeStats } from "@/lib/crm/dashboard";
import { LEAD_STATUS_LABELS } from "@/lib/crm/pipeline-labels";
import {
  PROPERTY_TYPE_LABELS,
  STATUS_LABELS,
  TRANSACTION_LABELS,
} from "@/lib/crm/property-labels";
import { Columns, Donut, HBars, Legend, SERIES } from "./charts";
import { WidgetEmpty, WidgetShell } from "./widgetShared";

type WidgetProps = { editing?: boolean; onRemove?: () => void };

function useOfficeStats() {
  const [data, setData] = useState<OfficeStats | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    getOfficeStats()
      .then((d) => alive && setData(d))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);
  return { data, failed };
}

function Body({
  data,
  failed,
  children,
}: {
  data: OfficeStats | null;
  failed: boolean;
  children: (d: OfficeStats) => React.ReactNode;
}) {
  if (failed) return <WidgetEmpty title="Nie udało się wczytać statystyk" />;
  if (!data) {
    return (
      <div className="space-y-3 p-4">
        <div className="h-24 animate-pulse rounded-md bg-primary/[0.06]" />
        <div className="h-3 w-2/3 animate-pulse rounded bg-primary/[0.06]" />
      </div>
    );
  }
  return <div className="p-4">{children(data)}</div>;
}

const lookup = (map: Record<string, string>, key: string) => map[key] ?? key;

export function OfficePropertiesWidget({ editing, onRemove }: WidgetProps) {
  const { data, failed } = useOfficeStats();
  return (
    <WidgetShell
      title="Statystyki biura: oferty"
      subtitle="Wg statusu oraz sprzedaż / wynajem"
      href="/crm/properties"
      linkLabel="Oferty"
      editing={editing}
      onRemove={onRemove}
    >
      <Body data={data} failed={failed}>
        {(d) => {
          const slices = Object.entries(d.properties_by_status).map(
            ([k, v], i) => ({
              label: lookup(STATUS_LABELS as Record<string, string>, k),
              value: v,
              color: SERIES[i % SERIES.length],
            }),
          );
          const tx = Object.entries(d.properties_by_transaction);
          return (
            <div className="flex flex-col items-center gap-4">
              <Donut slices={slices} centerLabel="ofert" />
              <Legend
                items={slices.map((s) => ({
                  label: s.label,
                  color: s.color,
                  value: s.value,
                }))}
              />
              <p className="text-xs text-foreground/55">
                {tx
                  .map(
                    ([k, v]) =>
                      `${lookup(TRANSACTION_LABELS as Record<string, string>, k)}: ${v}`,
                  )
                  .join(" · ")}
              </p>
            </div>
          );
        }}
      </Body>
    </WidgetShell>
  );
}

export function OfficeLeadsWidget({ editing, onRemove }: WidgetProps) {
  const { data, failed } = useOfficeStats();
  return (
    <WidgetShell
      title="Statystyki biura: leady"
      subtitle="Zgłoszenia wg etapu"
      href="/crm/leads"
      linkLabel="Leady"
      editing={editing}
      onRemove={onRemove}
    >
      <Body data={data} failed={failed}>
        {(d) => {
          const rows = Object.entries(d.leads_by_status).map(([k, v]) => ({
            label: lookup(LEAD_STATUS_LABELS as Record<string, string>, k),
            values: [v],
          }));
          return rows.length ? (
            <HBars rows={rows} />
          ) : (
            <WidgetEmpty title="Brak leadów" />
          );
        }}
      </Body>
    </WidgetShell>
  );
}

function weekLabel(iso: string) {
  const [, m, d] = iso.split("-");
  return `${d}.${m}`;
}

export function OfficeActivityWidget({ editing, onRemove }: WidgetProps) {
  const { data, failed } = useOfficeStats();
  return (
    <WidgetShell
      title="Statystyki biura: aktywność"
      subtitle="Oględziny i spotkania w ostatnich 8 tygodniach"
      href="/crm/calendar"
      linkLabel="Kalendarz"
      editing={editing}
      onRemove={onRemove}
    >
      <Body data={data} failed={failed}>
        {(d) => (
          <div className="space-y-3">
            <div className="h-44">
              <Columns
                seriesCount={2}
                height={170}
                width={720}
                data={d.activity_by_week.map((w) => ({
                  label: weekLabel(w.week_start),
                  values: [w.viewings, w.appointments],
                }))}
              />
            </div>
            <Legend
              items={[
                { label: "Oględziny", color: SERIES[0] },
                { label: "Spotkania", color: SERIES[1] },
              ]}
            />
          </div>
        )}
      </Body>
    </WidgetShell>
  );
}

const MONTHS = [
  "sty",
  "lut",
  "mar",
  "kwi",
  "maj",
  "cze",
  "lip",
  "sie",
  "wrz",
  "paź",
  "lis",
  "gru",
];

export function OfficeContractsWidget({ editing, onRemove }: WidgetProps) {
  const { data, failed } = useOfficeStats();
  return (
    <WidgetShell
      title="Statystyki biura: umowy"
      subtitle="Nowe umowy pośrednictwa, 6 miesięcy"
      href="/crm/contracts"
      linkLabel="Umowy"
      editing={editing}
      onRemove={onRemove}
    >
      <Body data={data} failed={failed}>
        {(d) => (
          <div className="h-44">
            <Columns
              height={170}
              data={d.contracts_by_month.map((m) => ({
                label: MONTHS[Number(m.month.slice(5)) - 1] ?? m.month,
                values: [m.contracts],
              }))}
            />
          </div>
        )}
      </Body>
    </WidgetShell>
  );
}

export function OfficeAgentsWidget({ editing, onRemove }: WidgetProps) {
  const { data, failed } = useOfficeStats();
  return (
    <WidgetShell
      title="Statystyki biura: agenci"
      subtitle="Oferty i klienci na agenta"
      href="/crm/team"
      linkLabel="Zespół"
      editing={editing}
      onRemove={onRemove}
    >
      <Body data={data} failed={failed}>
        {(d) =>
          d.agents_load.length ? (
            <div className="space-y-3">
              <HBars
                series={2}
                rows={d.agents_load.map((a) => ({
                  label: a.name,
                  values: [a.offers, a.clients],
                }))}
              />
              <Legend
                items={[
                  { label: "Oferty", color: SERIES[0] },
                  { label: "Klienci", color: SERIES[1] },
                ]}
              />
            </div>
          ) : (
            <WidgetEmpty title="Brak agentów" />
          )
        }
      </Body>
    </WidgetShell>
  );
}

export function OfficePricesWidget({ editing, onRemove }: WidgetProps) {
  const { data, failed } = useOfficeStats();
  const fmt = (n: number) => `${n.toLocaleString("pl-PL")} zł`;
  return (
    <WidgetShell
      title="Statystyki biura: ceny za m²"
      subtitle="Średnia dla ofert sprzedaży"
      href="/crm/properties"
      linkLabel="Oferty"
      editing={editing}
      onRemove={onRemove}
    >
      <Body data={data} failed={failed}>
        {(d) =>
          d.price_per_m2.length ? (
            <HBars
              format={fmt}
              rows={d.price_per_m2.map((p) => ({
                label: `${lookup(PROPERTY_TYPE_LABELS as Record<string, string>, p.property_type)} (${p.count})`,
                values: [p.avg],
              }))}
            />
          ) : (
            <WidgetEmpty title="Brak ofert sprzedaży" />
          )
        }
      </Body>
    </WidgetShell>
  );
}
