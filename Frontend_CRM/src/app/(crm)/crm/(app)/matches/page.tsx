/**
 * Skrzynka dopasowań — score, budżet klienta, podgląd oferty vs wymagania.
 */
"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CrmPageHeader } from "@/components/crm/shell/CrmPageHeader";
import {
  MatchPreviewBubble,
  type MatchPreviewAnchor,
} from "@/components/crm/matches/MatchPreviewBubble";
import {
  ClientSearchInput,
  type SelectedClient,
} from "@/components/crm/clients/ClientSearchInput";
import { Loader2, RefreshCw, Sparkles, Users } from "@/components/crm/icons";
import {
  Avatar,
  buttonClass,
  DataTable,
  FilterBar,
  FilterSelect,
  LoadingState,
  useToast,
} from "@/components/crm/ui";
import {
  getClient,
  listMatches,
  runClientMatching,
  updateMatch,
  type CrmMatch,
} from "@/lib/crm/clients";
import { MATCH_FEEDBACK_LABELS, matchScoreTone } from "@/lib/crm/client-labels";
import {
  compareToRange,
  formatBudget,
  matchFitTone,
} from "@/lib/crm/match-compare";
import { formatPrice, PROPERTY_TYPE_LABELS } from "@/lib/crm/property-labels";
import type { PropertyType } from "@/types";

const FEEDBACK_ACTIONS = [
  { value: "interested", label: "Zainteresowany" },
  { value: "maybe", label: "Może" },
  { value: "not_interested", label: "Odrzuć" },
  { value: "no_response", label: "Brak odp." },
] as const;

function MatchesInbox() {
  const searchParams = useSearchParams();
  const { error, success, info } = useToast();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<CrmMatch[]>([]);
  // Klient wybrany w wyszukiwarce; `clientId` trafia do zapytania o dopasowania.
  const [selectedClient, setSelectedClient] = useState<SelectedClient | null>(
    null,
  );
  const [clientId, setClientId] = useState(
    () => searchParams.get("client") || "",
  );
  const [notified, setNotified] = useState("");
  const [feedback, setFeedback] = useState("");
  const [runningFor, setRunningFor] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [preview, setPreview] = useState<MatchPreviewAnchor | null>(null);

  // Link z karty klienta (?client=ID) — pobierz dane, żeby pokazać jego nazwisko w polu.
  useEffect(() => {
    const fromUrl = Number(searchParams.get("client"));
    if (!fromUrl) return;
    void getClient(fromUrl)
      .then((client) => {
        setSelectedClient(client);
        setClientId(String(client.id));
      })
      .catch(() => undefined);
  }, [searchParams]);

  function selectClient(client: SelectedClient | null) {
    setSelectedClient(client);
    setClientId(client ? String(client.id) : "");
  }

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listMatches({
        client: clientId || undefined,
        notified: notified || undefined,
        feedback: feedback || undefined,
      });
      setRows(data.results);
    } catch (e) {
      error(
        "Nie wczytano dopasowań",
        e instanceof Error ? e.message : "Sprawdź API.",
      );
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [clientId, notified, feedback, error]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 150);
    return () => window.clearTimeout(t);
  }, [load]);

  async function handleFeedback(matchId: number, value: string) {
    setBusyId(matchId);
    try {
      const updated = await updateMatch(matchId, { feedback: value });
      setRows((prev) => prev.map((m) => (m.id === matchId ? updated : m)));
      success("Opinia zapisana", MATCH_FEEDBACK_LABELS[value] ?? value);
    } catch (e) {
      error(
        "Błąd feedbacku",
        e instanceof Error ? e.message : "Nie udało się zapisać.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleNotified(match: CrmMatch) {
    setBusyId(match.id);
    try {
      const updated = await updateMatch(match.id, {
        notified: !match.notified,
      });
      setRows((prev) => prev.map((m) => (m.id === match.id ? updated : m)));
    } catch (e) {
      error(
        "Błąd flagi",
        e instanceof Error ? e.message : "Nie udało się zapisać.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleRunMatching() {
    const id = Number(clientId);
    if (!id) {
      info(
        "Wybierz kupującego",
        "Matching działa w kontekście jednego klienta kupującego.",
      );
      return;
    }
    setRunningFor(id);
    info("Dopasowanie…", "Odświeżam listę dopasowań klienta.");
    try {
      const result = await runClientMatching(id);
      success(
        "Matching zakończony",
        `Nowe: ${result.created}, zaktualizowane: ${result.updated}.`,
      );
      await load();
    } catch (e) {
      error(
        "Matching nieudany",
        e instanceof Error ? e.message : "Spróbuj ponownie.",
      );
    } finally {
      setRunningFor(null);
    }
  }

  return (
    <section className="space-y-6">
      <CrmPageHeader
        title="Dopasowania"
        description="Kupujący dopasowani do ofert: budżet, wynik i zgodność z wymaganiami."
        icon={Sparkles}
        actions={
          <button
            type="button"
            disabled={!clientId || runningFor != null}
            onClick={() => void handleRunMatching()}
            className={buttonClass("primary")}
          >
            {runningFor != null ? (
              <Loader2
                size={16}
                strokeWidth={1.75}
                className="animate-spin"
                aria-hidden
              />
            ) : (
              <RefreshCw size={16} strokeWidth={1.75} aria-hidden />
            )}
            {runningFor != null ? "Trwa dopasowywanie…" : "Dopasuj oferty"}
          </button>
        }
      />

      <FilterBar
        resultCount={loading ? undefined : rows.length}
        hasActiveFilters={Boolean(clientId || notified || feedback)}
        onReset={() => {
          selectClient(null);
          setNotified("");
          setFeedback("");
        }}
      >
        <ClientSearchInput
          className="min-w-[16rem] flex-1"
          label="Klient (kupujący)"
          placeholder="Szukaj po imieniu i nazwisku"
          role="buyer"
          selected={selectedClient}
          onSelect={selectClient}
        />
        <FilterSelect
          label="Powiadomiono"
          value={notified}
          onChange={setNotified}
          options={[
            { value: "1", label: "Tak" },
            { value: "0", label: "Nie" },
          ]}
        />
        <FilterSelect
          label="Feedback"
          value={feedback}
          onChange={setFeedback}
          options={[
            { value: "none", label: "Bez feedbacku" },
            ...FEEDBACK_ACTIONS.map((f) => ({
              value: f.value,
              label: f.label,
            })),
          ]}
        />
      </FilterBar>

      {runningFor != null ? (
        <div className="rounded-agency border border-primary/10 bg-primary/[0.03] px-4 py-3 text-sm text-foreground/70">
          Matching w toku dla klienta #{runningFor}…
        </div>
      ) : null}

      <DataTable
        loading={loading}
        rows={rows}
        rowKey={(row) => row.id}
        emptyTitle="Brak nowych dopasowań"
        emptyDescription="Ustaw wymagania klienta i dopasuj oferty albo zmień filtry."
        emptyIcon={Sparkles}
        emptyAction={
          <Link
            href="/crm/clients"
            className="inline-flex items-center gap-2 rounded-agency border border-primary/15 px-4 py-2 text-sm font-medium text-primary"
          >
            <Users size={16} strokeWidth={1.75} aria-hidden />
            Przejdź do klientów
          </Link>
        }
        columns={[
          {
            key: "client",
            header: "Klient",
            cell: (row) => (
              <Link
                href={`/crm/clients/${row.client}`}
                className="inline-flex items-center gap-2.5 font-medium text-primary hover:underline"
                onClick={(e) => e.stopPropagation()}
              >
                <Avatar name={row.client_name || "Klient"} />
                {row.client_name}
              </Link>
            ),
          },
          {
            key: "budget",
            header: "Budżet klienta",
            cell: (row) => {
              const fit = compareToRange(
                row.property_price,
                row.req_price_min,
                row.req_price_max,
              );
              return (
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground/85">
                    {formatBudget(
                      row.req_price_min,
                      row.req_price_max,
                      formatPrice,
                    )}
                  </p>
                  {row.property_price != null ? (
                    <span
                      className={[
                        "inline-block rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                        matchFitTone(fit),
                      ].join(" ")}
                    >
                      Oferta: {formatPrice(row.property_price)}
                    </span>
                  ) : null}
                </div>
              );
            },
          },
          {
            key: "property",
            header: "Oferta",
            cell: (row) => (
              <div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const rect = e.currentTarget.getBoundingClientRect();
                    setPreview((prev) =>
                      prev?.match.id === row.id ? null : { match: row, rect },
                    );
                  }}
                  className="text-left font-medium text-primary underline-offset-2 transition hover:underline"
                >
                  {row.property_title}
                </button>
                <div className="text-xs text-foreground/45">
                  {PROPERTY_TYPE_LABELS[row.property_type as PropertyType] ??
                    row.property_type ??
                    "-"}
                  {" · "}
                  {row.property_city ?? "-"}
                  {row.property_area != null
                    ? ` · ${row.property_area} m²`
                    : ""}
                </div>
              </div>
            ),
          },
          {
            key: "score",
            header: "Score",
            className: "text-right",
            cell: (row) => (
              <div className="flex items-center justify-end gap-2.5">
                <div
                  className="h-1.5 w-16 overflow-hidden rounded-full bg-foreground/10"
                  role="presentation"
                >
                  <div
                    className={[
                      "h-full rounded-full transition-all duration-700",
                      row.score >= 75
                        ? "bg-emerald-500"
                        : row.score >= 50
                          ? "bg-amber-500"
                          : "bg-foreground/30",
                    ].join(" ")}
                    style={{
                      width: `${Math.min(100, Math.max(0, row.score))}%`,
                    }}
                  />
                </div>
                <span
                  className={[
                    "w-10 text-right font-semibold tabular-nums",
                    matchScoreTone(row.score),
                  ].join(" ")}
                >
                  {row.score}%
                </span>
              </div>
            ),
          },
          {
            key: "notified",
            header: "Powiadomiono",
            cell: (row) => (
              <button
                type="button"
                disabled={busyId === row.id}
                onClick={(e) => {
                  e.stopPropagation();
                  void handleToggleNotified(row);
                }}
                className={[
                  "rounded-full px-2.5 py-0.5 text-xs font-medium transition",
                  row.notified
                    ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                    : "bg-foreground/8 text-foreground/55 hover:bg-primary/8",
                ].join(" ")}
              >
                {row.notified ? "Tak" : "Nie"}
              </button>
            ),
          },
          {
            key: "feedback",
            header: "Feedback",
            cell: (row) => (
              <div
                className="flex flex-wrap gap-1"
                onClick={(e) => e.stopPropagation()}
              >
                {FEEDBACK_ACTIONS.map((f) => {
                  const active = row.feedback === f.value;
                  return (
                    <button
                      key={f.value}
                      type="button"
                      disabled={busyId === row.id}
                      onClick={() => void handleFeedback(row.id, f.value)}
                      className={[
                        "rounded-md px-2 py-0.5 text-[11px] font-medium transition",
                        active
                          ? "bg-primary text-background"
                          : "border border-primary/12 text-foreground/60 hover:bg-primary/5",
                      ].join(" ")}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            ),
          },
        ]}
      />

      <MatchPreviewBubble preview={preview} onClose={() => setPreview(null)} />
    </section>
  );
}

export default function CrmMatchesPage() {
  return (
    <Suspense fallback={<LoadingState label="Wczytywanie dopasowań…" />}>
      <MatchesInbox />
    </Suspense>
  );
}
