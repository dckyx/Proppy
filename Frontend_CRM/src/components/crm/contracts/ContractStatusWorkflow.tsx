"use client";

/** Cykl życia statusu umowy wg dozwolonych przejść z API. */

import {
  CONTRACT_STATUS_ORDER,
  contractStatusLabels,
  contractStatusTone,
} from "@/lib/crm/contract-labels";
import { copy, useLocale } from "@/lib/i18n";
import type { ContractStatus } from "@/types/crm";

const ui = {
  pl: {
    title: "Status umowy",
    current: "Aktualny status",
    changeTo: "Zmień na:",
    forbidden: "Niedozwolona zmiana",
    allowed: "Dozwolone przejścia:",
    none: "Brak dalszych przejść ze statusu końcowego.",
  },
  en: {
    title: "Contract status",
    current: "Current status",
    changeTo: "Change to:",
    forbidden: "Transition not allowed",
    allowed: "Allowed transitions:",
    none: "No further transitions from a terminal status.",
  },
};

type ContractStatusWorkflowProps = {
  status: string;
  allowed: string[];
  busy?: boolean;
  onChange: (next: string) => void;
};

export function ContractStatusWorkflow({
  status,
  allowed,
  busy,
  onChange,
}: ContractStatusWorkflowProps) {
  const { locale } = useLocale();
  const t = copy(locale, ui);
  const labels = contractStatusLabels(locale);
  const allowedSet = new Set(allowed);

  return (
    <div className="space-y-3 rounded-agency border border-primary/10 bg-background p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-foreground">{t.title}</h3>
        <span
          className={[
            "inline-flex rounded-md px-2 py-0.5 text-xs font-medium",
            contractStatusTone(status),
          ].join(" ")}
        >
          {labels[status as ContractStatus] ?? status}
        </span>
      </div>

      <ol className="flex flex-wrap gap-2">
        {CONTRACT_STATUS_ORDER.map((s) => {
          const isCurrent = s === status;
          const canGo = allowedSet.has(s);
          return (
            <li key={s}>
              <button
                type="button"
                disabled={busy || isCurrent || !canGo}
                onClick={() => onChange(s)}
                title={
                  isCurrent
                    ? t.current
                    : canGo
                      ? `${t.changeTo} ${labels[s]}`
                      : t.forbidden
                }
                className={[
                  "rounded-md border px-2.5 py-1.5 text-xs font-medium transition",
                  isCurrent
                    ? "border-primary bg-primary text-background"
                    : canGo
                      ? "border-primary/20 bg-primary/[0.04] text-foreground hover:border-primary/40"
                      : "cursor-not-allowed border-primary/8 text-foreground/30",
                ].join(" ")}
              >
                {labels[s]}
              </button>
            </li>
          );
        })}
      </ol>

      {allowed.length > 0 ? (
        <p className="text-xs text-foreground/45">
          {t.allowed}{" "}
          {allowed.map((s) => labels[s as ContractStatus] ?? s).join(", ")}
        </p>
      ) : (
        <p className="text-xs text-foreground/45">{t.none}</p>
      )}
    </div>
  );
}
