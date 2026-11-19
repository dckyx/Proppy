/**
 * Okno usuwania członka zespołu z przekazaniem jego ofert.
 *
 * Proces (admin):
 *   1. Wybór sposobu: jeden agent przejmuje wszystkie oferty albo każda oferta
 *      trafia do wskazanego agenta osobno.
 *   2. Podsumowanie i potwierdzenie: konto jest usuwane razem z przepisaniem
 *      ofert w jednej operacji na serwerze (albo wszystko, albo nic).
 *
 * Gdy użytkownik nie ma ofert, okno ogranicza się do samego potwierdzenia.
 */
"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ChevronRight,
  Loader2,
  Trash2,
  TriangleAlert,
} from "@/components/crm/icons";
import { AgentPicker, agentName } from "@/components/crm/team/AgentPicker";
import {
  Avatar,
  buttonClass,
  Modal,
  SegmentedControl,
  useToast,
} from "@/components/crm/ui";
import { inputClass as selectClass } from "@/components/crm/ui/form";
import { listProperties, type CrmPropertyListItem } from "@/lib/crm/properties";
import {
  formatPrice,
  STATUS_LABELS,
  statusTone,
} from "@/lib/crm/property-labels";
import {
  listTeamUsers,
  offboardTeamUser,
  type TeamUser,
} from "@/lib/crm/users";

type Mode = "all" | "individual";
type Step = "assign" | "confirm";

const MODE_OPTIONS: { value: Mode; label: string }[] = [
  { value: "all", label: "Jeden agent przejmuje wszystko" },
  { value: "individual", label: "Przypisz każdą ofertę osobno" },
];

type Props = {
  user: TeamUser;
  onClose: () => void;
  /** Wywoływane po udanym usunięciu konta (np. odświeżenie listy zespołu). */
  onDone: () => void;
};

export function RemoveMemberDialog({ user, onClose, onDone }: Props) {
  const { success, error } = useToast();

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [offers, setOffers] = useState<CrmPropertyListItem[]>([]);
  const [candidates, setCandidates] = useState<TeamUser[]>([]);

  const [step, setStep] = useState<Step>("assign");
  const [mode, setMode] = useState<Mode>("all");
  const [allAgent, setAllAgent] = useState<number | null>(null);
  const [assignments, setAssignments] = useState<Record<number, number>>({});
  const [bulkAgent, setBulkAgent] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      listProperties({ agent: user.id, archived: "include" }),
      listTeamUsers(),
    ])
      .then(([props, team]) => {
        if (cancelled) return;
        setOffers(props.results);
        setCandidates(
          team.results.filter(
            (u) => u.id !== user.id && u.is_active !== false && !u.deleted_at,
          ),
        );
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user.id]);

  const byId = useMemo(
    () => new Map(candidates.map((c) => [c.id, c])),
    [candidates],
  );

  const hasOffers = offers.length > 0;
  const assignedCount = offers.filter((o) => assignments[o.id]).length;
  const complete =
    !hasOffers ||
    (mode === "all" ? allAgent !== null : assignedCount === offers.length);

  /** Agent docelowy dla danej oferty (zależnie od trybu). */
  function targetOf(offerId: number): number | null {
    return mode === "all" ? allAgent : (assignments[offerId] ?? null);
  }

  /** Podsumowanie: ile ofert przejmie który agent. */
  const summary = useMemo(() => {
    const counts = new Map<number, number>();
    for (const o of offers) {
      const target = mode === "all" ? allAgent : (assignments[o.id] ?? null);
      if (target !== null) counts.set(target, (counts.get(target) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([id, count]) => ({ agent: byId.get(id), count }))
      .filter((r): r is { agent: TeamUser; count: number } => Boolean(r.agent))
      .sort((a, b) => b.count - a.count);
  }, [offers, mode, allAgent, assignments, byId]);

  function applyToUnassigned() {
    if (bulkAgent === null) return;
    setAssignments((prev) => {
      const next = { ...prev };
      for (const o of offers) if (!next[o.id]) next[o.id] = bulkAgent;
      return next;
    });
  }

  async function submit() {
    setSubmitting(true);
    try {
      const body =
        mode === "all"
          ? ({ mode: "all", agent: allAgent ?? undefined } as const)
          : ({
              mode: "individual",
              assignments: Object.fromEntries(
                offers.map((o) => [String(o.id), targetOf(o.id) as number]),
              ),
            } as const);
      const res = await offboardTeamUser(user.id, body);
      success(
        "Konto usunięte",
        res.reassigned > 0
          ? `Przypisano ${res.reassigned} ofert innym agentom.`
          : "Użytkownik został usunięty z zespołu.",
      );
      onDone();
    } catch (e) {
      error(
        "Nie usunięto konta",
        e instanceof Error ? e.message : "Spróbuj ponownie.",
      );
      setSubmitting(false);
    }
  }

  const name = agentName(user);
  const noOneToTake = hasOffers && candidates.length === 0;

  /* ---------------------------- stopka ---------------------------- */

  const footer = (
    <>
      <button
        type="button"
        onClick={step === "confirm" ? () => setStep("assign") : onClose}
        disabled={submitting}
        className={buttonClass("ghost")}
      >
        {step === "confirm" ? "Wstecz" : "Anuluj"}
      </button>

      {step === "assign" && hasOffers ? (
        <button
          type="button"
          disabled={!complete || noOneToTake}
          onClick={() => setStep("confirm")}
          className={buttonClass("primary")}
        >
          Dalej
          <ChevronRight size={16} strokeWidth={1.75} aria-hidden />
        </button>
      ) : (
        <button
          type="button"
          disabled={loading || loadFailed || submitting || !complete}
          onClick={() => void submit()}
          className={`${buttonClass("primary")} bg-red-600! hover:bg-red-700!`}
        >
          {submitting ? (
            <Loader2
              size={15}
              strokeWidth={1.75}
              className="animate-spin"
              aria-hidden
            />
          ) : (
            <Trash2 size={15} strokeWidth={1.75} aria-hidden />
          )}
          {hasOffers ? "Przypisz oferty i usuń konto" : "Usuń konto"}
        </button>
      )}
    </>
  );

  /* ---------------------------- treść ---------------------------- */

  let body: React.ReactNode;
  if (loading) {
    body = (
      <div className="flex items-center justify-center gap-3 py-10 text-sm text-foreground/55">
        <Loader2 size={16} className="animate-spin" aria-hidden />
        Sprawdzam oferty użytkownika…
      </div>
    );
  } else if (loadFailed) {
    body = (
      <p className="rounded-md bg-red-500/10 px-3 py-3 text-sm text-red-800">
        Nie udało się pobrać ofert użytkownika. Zamknij okno i spróbuj ponownie.
      </p>
    );
  } else if (step === "confirm") {
    body = (
      <Confirm user={user} offersCount={offers.length} summary={summary} />
    );
  } else if (!hasOffers) {
    body = (
      <div className="space-y-3">
        <MemberHeader
          user={user}
          line="Ten użytkownik nie prowadzi żadnych ofert."
        />
        <p className="text-sm text-foreground/65">
          Konto zostanie usunięte z zespołu i dezaktywowane. Administrator może
          je później przywrócić.
        </p>
      </div>
    );
  } else if (noOneToTake) {
    body = (
      <div className="space-y-3">
        <MemberHeader user={user} line={`Prowadzi ${offers.length} ofert.`} />
        <p className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
          <TriangleAlert
            size={16}
            strokeWidth={1.75}
            aria-hidden
            className="mt-0.5 shrink-0"
          />
          W biurze nie ma innego aktywnego użytkownika, który mógłby przejąć
          oferty. Zaproś agenta albo aktywuj istniejące konto.
        </p>
      </div>
    );
  } else {
    body = (
      <div className="space-y-4">
        <MemberHeader
          user={user}
          line={`Prowadzi ${offers.length} ofert. Zanim usuniesz konto, wskaż, kto je przejmie.`}
        />

        <SegmentedControl
          ariaLabel="Sposób przekazania ofert"
          value={mode}
          onChange={setMode}
          options={MODE_OPTIONS}
        />

        <AnimatePresence mode="wait" initial={false}>
          {mode === "all" ? (
            <motion.div
              key="all"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-3"
            >
              <AgentPicker
                label="Agent, który przejmie wszystkie oferty"
                agents={candidates}
                value={allAgent}
                onChange={setAllAgent}
                limit={50}
              />
              <OfferList offers={offers} compact />
            </motion.div>
          ) : (
            <motion.div
              key="individual"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-3"
            >
              <div className="flex flex-wrap items-end gap-2 rounded-md border border-primary/10 bg-primary/[0.03] p-3">
                <AgentPicker
                  className="min-w-[14rem] flex-1"
                  label="Szybkie przypisanie"
                  placeholder="Wybierz agenta dla pozostałych ofert…"
                  agents={candidates}
                  value={bulkAgent}
                  onChange={setBulkAgent}
                  limit={50}
                />
                <button
                  type="button"
                  onClick={applyToUnassigned}
                  disabled={
                    bulkAgent === null || assignedCount === offers.length
                  }
                  className={buttonClass("secondary")}
                >
                  Przypisz nieprzypisane
                </button>
              </div>

              <Progress done={assignedCount} total={offers.length} />

              <ul className="max-h-[42vh] space-y-2 overflow-y-auto pr-1">
                {offers.map((o) => {
                  const picked = assignments[o.id];
                  return (
                    <li
                      key={o.id}
                      className={[
                        "flex flex-wrap items-center gap-3 rounded-md border px-3 py-2.5 transition-colors",
                        picked
                          ? "border-emerald-300/70 bg-emerald-500/[0.05]"
                          : "border-primary/10 bg-background",
                      ].join(" ")}
                    >
                      <OfferInfo offer={o} />
                      <select
                        aria-label={`Agent dla oferty ${o.title}`}
                        value={picked ?? ""}
                        onChange={(e) => {
                          const v = e.target.value;
                          setAssignments((prev) => {
                            const next = { ...prev };
                            if (v) next[o.id] = Number(v);
                            else delete next[o.id];
                            return next;
                          });
                        }}
                        className={`${selectClass} w-full sm:w-52`}
                      >
                        <option value="">Wybierz agenta…</option>
                        {candidates.map((c) => (
                          <option key={c.id} value={c.id}>
                            {agentName(c)}
                          </option>
                        ))}
                      </select>
                    </li>
                  );
                })}
              </ul>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <Modal
      size="lg"
      title="Usuń konto użytkownika"
      subtitle={
        hasOffers && !loading && !loadFailed ? (
          <StepIndicator step={step} />
        ) : undefined
      }
      onClose={submitting ? () => {} : onClose}
      footer={footer}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={loading ? "loading" : `${step}-${name}`}
          initial={{ opacity: 0, x: step === "confirm" ? 16 : -16 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        >
          {body}
        </motion.div>
      </AnimatePresence>
    </Modal>
  );
}

/* ------------------------- elementy pomocnicze ------------------------- */

function MemberHeader({ user, line }: { user: TeamUser; line: string }) {
  return (
    <div className="flex items-center gap-3">
      <Avatar name={agentName(user)} size="lg" />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-foreground">
          {agentName(user)}
        </p>
        <p className="text-xs text-foreground/55">{line}</p>
      </div>
    </div>
  );
}

function StepIndicator({ step }: { step: Step }) {
  const items: { id: Step; label: string }[] = [
    { id: "assign", label: "1. Oferty" },
    { id: "confirm", label: "2. Potwierdzenie" },
  ];
  return (
    <span className="flex items-center gap-2">
      {items.map((it, i) => (
        <span key={it.id} className="flex items-center gap-2">
          {i > 0 ? (
            <span className="h-px w-5 bg-primary/20" aria-hidden />
          ) : null}
          <span
            className={
              it.id === step
                ? "font-semibold text-primary"
                : "text-foreground/45"
            }
          >
            {it.label}
          </span>
        </span>
      ))}
    </span>
  );
}

function Progress({ done, total }: { done: number; total: number }) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs text-foreground/55">
        <span>
          Przypisano{" "}
          <strong className="tabular-nums text-foreground/80">
            {done} z {total}
          </strong>
        </span>
        <span className="tabular-nums">{pct}%</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-primary/10">
        <motion.div
          className="h-full rounded-full bg-primary"
          initial={false}
          animate={{ width: `${pct}%` }}
          transition={{ type: "spring", stiffness: 220, damping: 30 }}
        />
      </div>
    </div>
  );
}

function OfferInfo({ offer }: { offer: CrmPropertyListItem }) {
  return (
    <div className="min-w-0 flex-1 basis-48">
      <p className="truncate text-sm font-medium text-foreground">
        {offer.title}
      </p>
      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-foreground/55">
        {offer.location?.city ? <span>{offer.location.city}</span> : null}
        <span className="tabular-nums">
          {formatPrice(offer.price, offer.currency)}
        </span>
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${statusTone(offer.status)}`}
        >
          {STATUS_LABELS[offer.status as keyof typeof STATUS_LABELS] ??
            offer.status}
        </span>
      </p>
    </div>
  );
}

function OfferList({
  offers,
  compact,
}: {
  offers: CrmPropertyListItem[];
  compact?: boolean;
}) {
  return (
    <div>
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-foreground/45">
        Oferty do przekazania ({offers.length})
      </p>
      <ul
        className={[
          "divide-y divide-primary/8 overflow-y-auto rounded-md border border-primary/10",
          compact ? "max-h-44" : "max-h-72",
        ].join(" ")}
      >
        {offers.map((o) => (
          <li key={o.id} className="px-3 py-2">
            <OfferInfo offer={o} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function Confirm({
  user,
  offersCount,
  summary,
}: {
  user: TeamUser;
  offersCount: number;
  summary: { agent: TeamUser; count: number }[];
}) {
  return (
    <div className="space-y-4">
      <p className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-900">
        <TriangleAlert
          size={16}
          strokeWidth={1.75}
          aria-hidden
          className="mt-0.5 shrink-0"
        />
        <span>
          Konto <strong>{agentName(user)}</strong> zostanie usunięte i
          dezaktywowane. Oferty przejdą do nowych agentów od razu.
        </span>
      </p>

      <div>
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-foreground/45">
          Kto przejmie {offersCount} ofert
        </p>
        <ul className="divide-y divide-primary/8 rounded-md border border-primary/10">
          {summary.map(({ agent, count }) => (
            <li key={agent.id} className="flex items-center gap-3 px-3 py-2.5">
              <Avatar name={agentName(agent)} size="sm" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                {agentName(agent)}
              </span>
              <span className="rounded-full bg-primary/8 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-primary">
                {count}{" "}
                {count === 1 ? "oferta" : count < 5 ? "oferty" : "ofert"}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <p className="text-xs text-foreground/50">
        Każda zmiana jest zapisywana w dzienniku audytu, a nowi agenci dostaną
        powiadomienie.
      </p>
    </div>
  );
}
