/**
 * Dziennik audytu (admin) — kto, co i kiedy zmienił; rozwinięcie pokazuje zmienione pola.
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import { RequireAdmin } from "@/components/crm/auth/RequireRole";
import { CrmPageHeader } from "@/components/crm/CrmPageHeader";
import { ChevronDown, ClipboardList, FileText } from "@/components/crm/icons";
import {
  Avatar,
  Badge,
  CardListSkeleton,
  EmptyState,
  FilterBar,
  FilterSelect,
  useToast,
  type BadgeTone,
} from "@/components/crm/ui";
import { listAuditLogs, type CrmAuditLog } from "@/lib/crm/audit";
import { formatDateTime, formatRelativeTime } from "@/lib/crm/pipeline-labels";

const ENTITY_LABELS: Record<string, string> = {
  Property: "Oferta",
  Contract: "Umowa",
};

const ENTITY_OPTIONS = Object.entries(ENTITY_LABELS).map(([value, label]) => ({
  value,
  label,
}));

const ACTION_STYLE: Record<string, { label: string; tone: BadgeTone }> = {
  create: { label: "Dodanie", tone: "success" },
  update: { label: "Zmiana", tone: "info" },
  delete: { label: "Usunięcie", tone: "danger" },
  restore: { label: "Przywrócenie", tone: "warning" },
};

type Change = { field: string; before: unknown; after: unknown };

/** Pola, których wartość różni się między starym a nowym stanem. */
function changedFields(row: CrmAuditLog): Change[] {
  const before = row.old_data ?? {};
  const after = row.new_data ?? {};
  const fields = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...fields]
    .filter(
      (field) => JSON.stringify(before[field]) !== JSON.stringify(after[field]),
    )
    .map((field) => ({ field, before: before[field], after: after[field] }));
}

function show(value: unknown): string {
  if (value === null || value === undefined || value === "") return "-";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

function AuditList() {
  const { error } = useToast();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<CrmAuditLog[]>([]);
  const [entityType, setEntityType] = useState("");
  const [expanded, setExpanded] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listAuditLogs({
        entity_type: entityType || undefined,
      });
      setRows(data.results);
    } catch (e) {
      error(
        "Błąd",
        e instanceof Error ? e.message : "Nie udało się pobrać audytu.",
      );
    } finally {
      setLoading(false);
    }
  }, [entityType, error]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="space-y-6">
      <CrmPageHeader
        title="Dziennik audytu"
        description="Historia zmian ofert i umów: kto, co i kiedy zmienił."
        icon={ClipboardList}
      />

      <FilterBar
        resultCount={loading ? undefined : rows.length}
        hasActiveFilters={entityType !== ""}
        onReset={() => setEntityType("")}
      >
        <FilterSelect
          label="Rodzaj rekordu"
          value={entityType}
          onChange={setEntityType}
          allLabel="Wszystkie"
          options={ENTITY_OPTIONS}
        />
      </FilterBar>

      {loading ? (
        <CardListSkeleton count={4} />
      ) : rows.length === 0 ? (
        <EmptyState
          title="Brak wpisów"
          description="Zmiany ofert i umów pojawią się tutaj automatycznie."
          icon={ClipboardList}
        />
      ) : (
        <ul className="space-y-2.5">
          {rows.map((row) => {
            const open = expanded === row.id;
            const action = ACTION_STYLE[row.action] ?? {
              label: row.action,
              tone: "neutral" as const,
            };
            const actor =
              row.actor_label ??
              (row.actor ? `Użytkownik #${row.actor}` : "System");
            const changes = changedFields(row);
            return (
              <li
                key={row.id}
                className="animate-row-in overflow-hidden rounded-agency border border-primary/10 bg-background shadow-sm"
              >
                <button
                  type="button"
                  onClick={() => setExpanded(open ? null : row.id)}
                  aria-expanded={open}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-primary/[0.03]"
                >
                  <Avatar name={actor} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={action.tone}>{action.label}</Badge>
                      <span className="text-sm font-medium text-foreground">
                        {ENTITY_LABELS[row.model_name] ?? row.model_name} #
                        {row.object_id}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-foreground/55">
                      {actor} ·{" "}
                      <span title={formatDateTime(row.created_at)}>
                        {formatRelativeTime(row.created_at)}
                      </span>
                    </p>
                  </div>
                  <span className="hidden text-xs text-foreground/40 sm:block">
                    {changes.length > 0 ? `${changes.length} zmian` : ""}
                  </span>
                  <ChevronDown
                    size={16}
                    strokeWidth={1.75}
                    aria-hidden
                    className={[
                      "shrink-0 text-foreground/40 transition-transform",
                      open ? "rotate-180" : "",
                    ].join(" ")}
                  />
                </button>

                {open ? (
                  <div className="border-t border-primary/8 bg-primary/[0.02] px-4 py-3">
                    {changes.length === 0 ? (
                      <p className="text-xs text-foreground/50">
                        Brak szczegółów zmian.
                      </p>
                    ) : (
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="text-left text-[10px] uppercase tracking-wide text-foreground/40">
                            <th className="pb-1.5 pr-4 font-medium">Pole</th>
                            <th className="pb-1.5 pr-4 font-medium">Było</th>
                            <th className="pb-1.5 font-medium">Jest</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-primary/8">
                          {changes.map((c) => (
                            <tr key={c.field}>
                              <td className="py-1.5 pr-4 font-medium text-foreground/75">
                                {c.field}
                              </td>
                              <td className="py-1.5 pr-4 text-red-700/80 line-through decoration-red-300">
                                {show(c.before)}
                              </td>
                              <td className="py-1.5 font-medium text-emerald-800">
                                {show(c.after)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default function CrmAuditPage() {
  return (
    <RequireAdmin
      fallback={
        <EmptyState
          title="Brak dostępu"
          description="Dziennik audytu jest dostępny tylko dla administratora biura."
          icon={FileText}
        />
      }
    >
      <AuditList />
    </RequireAdmin>
  );
}
