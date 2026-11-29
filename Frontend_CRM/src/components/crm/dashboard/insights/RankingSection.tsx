/**
 * Pulpit: ranking agentów.
 */
"use client";

import { useEffect, useState } from "react";
import {
  getDashboardRanking,
  type RankingMetric,
  type RankingPeriod,
  type RankingRow,
} from "@/lib/crm/dashboard";
import {
  PanelEmpty,
  PanelError,
  PanelLoading,
  SegmentedControl,
} from "../asyncState";
import {
  AgentAvatar,
  METRIC_OPTIONS,
  PERIOD_OPTIONS,
  SectionHeader,
} from "./insights-utils";

export function RankingSection() {
  const [period, setPeriod] = useState<RankingPeriod>("week");
  const [metric, setMetric] = useState<RankingMetric>("sold");
  const [rows, setRows] = useState<RankingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const metricMeta =
    METRIC_OPTIONS.find((m) => m.id === metric) ?? METRIC_OPTIONS[0]!;

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    void getDashboardRanking(period, metric)
      .then((r) => {
        if (!cancelled) setRows(r.ranking);
      })
      .catch((e) => {
        if (!cancelled) {
          setRows([]);
          setError(
            e instanceof Error ? e.message : "Nie udało się pobrać rankingu.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [period, metric, reloadKey]);

  return (
    <section className="rounded-agency border border-primary/10 bg-background p-4 sm:p-5">
      <SectionHeader
        title="Ranking agentów"
        description={`Według: ${metricMeta.label.toLowerCase()} · okres: ${period === "week" ? "7 dni" : "30 dni"}`}
        actions={
          <>
            <SegmentedControl
              ariaLabel="Metryka rankingu"
              value={metric}
              options={METRIC_OPTIONS}
              onChange={setMetric}
            />
            <SegmentedControl
              ariaLabel="Okres rankingu"
              value={period}
              options={PERIOD_OPTIONS}
              onChange={setPeriod}
            />
          </>
        }
      />

      {loading ? (
        <PanelLoading label="Ładowanie rankingu…" />
      ) : error ? (
        <PanelError
          message={error}
          onRetry={() => setReloadKey((k) => k + 1)}
        />
      ) : rows.length === 0 ? (
        <PanelEmpty>Brak danych w wybranym okresie.</PanelEmpty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[28rem] border-collapse text-sm">
            <thead>
              <tr className="border-b border-primary/10 text-left text-xs text-foreground/50">
                <th className="px-2 py-2 font-medium">#</th>
                <th className="px-2 py-2 font-medium">Agent</th>
                <th className="px-2 py-2 font-medium text-right">
                  {metricMeta.label}
                </th>
                <th className="hidden px-2 py-2 font-medium text-right sm:table-cell">
                  Sprzedane
                </th>
                <th className="hidden px-2 py-2 font-medium text-right sm:table-cell">
                  Klienci
                </th>
                <th className="hidden px-2 py-2 font-medium text-right md:table-cell">
                  Oferty
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.agent_id}
                  className="border-b border-primary/8 last:border-0"
                >
                  <td className="px-2 py-2.5 tabular-nums text-foreground/50">
                    {row.rank}
                  </td>
                  <td className="px-2 py-2.5">
                    <span className="inline-flex items-center gap-2">
                      <AgentAvatar name={row.name} photo={row.photo_url} />
                      <span className="font-medium text-primary">
                        {row.name}
                      </span>
                    </span>
                  </td>
                  <td className="px-2 py-2.5 text-right font-semibold tabular-nums text-primary">
                    {row.value}
                  </td>
                  <td className="hidden px-2 py-2.5 text-right tabular-nums text-foreground/60 sm:table-cell">
                    {row.stats.sold}
                  </td>
                  <td className="hidden px-2 py-2.5 text-right tabular-nums text-foreground/60 sm:table-cell">
                    {row.stats.clients}
                  </td>
                  <td className="hidden px-2 py-2.5 text-right tabular-nums text-foreground/60 md:table-cell">
                    {row.stats.listings}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
