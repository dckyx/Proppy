/** Skrzynka dopasowań klientów do ofert */
"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CrmPageHeader } from "@/components/crm/shell/CrmPageHeader";
import {
  MatchPreviewBubble,
  type MatchPreviewAnchor,
} from "@/components/crm/matches/MatchPreviewBubble";
import {
  ClientSearchInput,
  type SelectedClient,
} from "@/components/crm/clients/ClientSearchInput";
import {
  FileText,
  Loader2,
  Mail,
  RefreshCw,
  Sparkles,
  Users,
} from "@/components/crm/icons";
import {
  Avatar,
  buttonClass,
  checkboxClass,
  DataTable,
  FilterBar,
  FilterSelect,
  FormField,
  LoadingState,
  Modal,
  inputClass,
  useToast,
} from "@/components/crm/ui";
import {
  getClient,
  listMatches,
  runClientMatching,
  sendMatchesToClient,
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

function formatShared(iso: string): string {
  return new Date(iso).toLocaleString("pl-PL", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Plakietka „przekazano klientowi”: sposób (e-mail albo PDF) i kiedy */
function SharedBadge({
  icon: Icon,
  label,
  at,
  tone,
}: {
  icon: typeof Mail;
  label: string;
  at: string;
  tone: string;
}) {
  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
        tone,
      ].join(" ")}
    >
      <Icon size={12} strokeWidth={2} aria-hidden />
      {label} · {formatShared(at)}
    </span>
  );
}

function MatchesInbox() {
  const searchParams = useSearchParams();
  const { error, success, info } = useToast();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<CrmMatch[]>([]);
  // klient wybrany w wyszukiwarce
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
  // zaznaczone dopasowania do wysłania klientowi (tylko jednego klienta naraz)
  const [selected, setSelected] = useState<number[]>([]);
  const [sendOpen, setSendOpen] = useState(false);
  const [sendNote, setSendNote] = useState("");
  const [sending, setSending] = useState(false);
  const selectedRows = rows.filter((r) => selected.includes(r.id));
  const selectedClientId = selectedRows[0]?.client ?? null;
  const reduceMotion = useReducedMotion();
  const spring = reduceMotion
    ? { duration: 0 }
    : ({ type: "spring", stiffness: 420, damping: 32 } as const);

  // link z karty klienta (?client=ID), pobieramy dane, żeby pokazać nazwisko w polu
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
      setSelected([]);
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

  function toggleSelected(id: number) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function handleDownloadPdf() {
    window.location.assign(
      `/api/crm/download/matches/pdf?ids=${selected.join(",")}`,
    );
    // serwer zapisuje pobranie PDF, więc oznaczamy też wiersze na liście
    const now = new Date().toISOString();
    setRows((prev) =>
      prev.map((m) =>
        selected.includes(m.id) ? { ...m, notified: true, pdf_at: now } : m,
      ),
    );
  }

  async function handleSend() {
    setSending(true);
    try {
      const result = await sendMatchesToClient({
        match_ids: selected,
        message: sendNote.trim() || undefined,
      });
      success("Wysłano", `Oferty (${result.sent}) wysłano na ${result.email}.`);
      setRows((prev) =>
        prev.map((m) =>
          selected.includes(m.id) ? { ...m, notified: true } : m,
        ),
      );
      setSelected([]);
      setSendNote("");
      setSendOpen(false);
    } catch (e) {
      error(
        "Nie wysłano",
        e instanceof Error ? e.message : "Spróbuj ponownie.",
      );
    } finally {
      setSending(false);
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
        description="Klienci dopasowani do ofert"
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

      <AnimatePresence initial={false}>
        {selected.length > 0 ? (
          <motion.div
            key="selection-bar"
            initial={reduceMotion ? false : { opacity: 0, y: -14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              reduceMotion ? undefined : { opacity: 0, y: -10, scale: 0.97 }
            }
            transition={spring}
            className="flex flex-wrap items-center justify-between gap-3 rounded-agency border border-primary/20 bg-primary/[0.06] px-4 py-3 text-sm shadow-sm"
          >
            <span className="flex items-center gap-2 text-foreground/75">
              Zaznaczone oferty:
              <span className="relative inline-flex h-6 min-w-6 items-center justify-center overflow-hidden rounded-full bg-primary px-1.5 text-xs font-semibold tabular-nums text-background">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={selected.length}
                    initial={reduceMotion ? false : { y: 12, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={reduceMotion ? undefined : { y: -12, opacity: 0 }}
                    transition={spring}
                  >
                    {selected.length}
                  </motion.span>
                </AnimatePresence>
              </span>
              · klient: {selectedRows[0]?.client_name}
            </span>
            <span className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelected([])}
                className={buttonClass("ghost", "sm")}
              >
                Odznacz
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                className={buttonClass("secondary", "sm")}
              >
                <FileText size={14} strokeWidth={1.75} aria-hidden />
                Pobierz PDF
              </button>
              <button
                type="button"
                onClick={() => setSendOpen(true)}
                className={buttonClass("primary", "sm")}
              >
                <Mail size={14} strokeWidth={1.75} aria-hidden />
                Wyślij e-mailem
              </button>
            </span>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <motion.div layout={!reduceMotion} transition={spring}>
        <DataTable
          loading={loading}
          rows={rows}
          rowKey={(row) => row.id}
          rowClassName={(row) =>
            row.emailed_at || row.pdf_at
              ? "bg-emerald-500/[0.04] shadow-[inset_3px_0_0_0_var(--agency-primary)]"
              : ""
          }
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
              key: "select",
              header: "",
              cell: (row) => {
                const otherClient =
                  selectedClientId != null && selectedClientId !== row.client;
                return (
                  <input
                    type="checkbox"
                    aria-label={`Zaznacz ofertę ${row.property_title}`}
                    className={checkboxClass}
                    checked={selected.includes(row.id)}
                    disabled={otherClient}
                    title={
                      otherClient
                        ? "Można wysłać oferty tylko jednemu klientowi naraz"
                        : undefined
                    }
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => toggleSelected(row.id)}
                  />
                );
              },
            },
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
              header: "Przekazano klientowi",
              cell: (row) =>
                row.emailed_at || row.pdf_at ? (
                  <div className="flex flex-col items-start gap-1">
                    {row.emailed_at ? (
                      <SharedBadge
                        icon={Mail}
                        label="Wysłano e-mailem"
                        at={row.emailed_at}
                        tone="bg-emerald-500/12 text-emerald-800 ring-emerald-500/25 dark:text-emerald-300"
                      />
                    ) : null}
                    {row.pdf_at ? (
                      <SharedBadge
                        icon={FileText}
                        label="Pobrano PDF"
                        at={row.pdf_at}
                        tone="bg-sky-500/12 text-sky-800 ring-sky-500/25 dark:text-sky-300"
                      />
                    ) : null}
                  </div>
                ) : (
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
      </motion.div>

      <MatchPreviewBubble preview={preview} onClose={() => setPreview(null)} />

      {sendOpen ? (
        <Modal
          title="Wyślij oferty klientowi"
          subtitle={selectedRows[0]?.client_name}
          size="sm"
          onClose={() => setSendOpen(false)}
          footer={
            <>
              <button
                type="button"
                onClick={() => setSendOpen(false)}
                className={buttonClass("ghost")}
              >
                Anuluj
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => void handleSend()}
                className={buttonClass("primary")}
              >
                {sending ? "Wysyłanie…" : `Wyślij (${selected.length})`}
              </button>
            </>
          }
        >
          <FormField label="Wiadomość do klienta (opcjonalnie)">
            <textarea
              rows={4}
              maxLength={1000}
              value={sendNote}
              onChange={(e) => setSendNote(e.target.value)}
              className={inputClass}
            />
          </FormField>
        </Modal>
      ) : null}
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
