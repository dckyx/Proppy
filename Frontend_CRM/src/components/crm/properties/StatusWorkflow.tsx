"use client";

/** Zmiana statusu oferty zgodnie z dozwolonymi przejściami z API. */

import { SectionCard } from "@/components/crm/ui";
import {
  STATUS_ORDER,
  statusLabels,
  statusTone,
} from "@/lib/crm/property-labels";
import { copy, useLocale } from "@/lib/i18n";
import type { PropertyStatus } from "@/types";

const ui = {
  pl: {
    title: "Status oferty",
    subtitle: "Dozwolone przejścia wynikają z reguł biura.",
    current: "Aktualny status",
    changeTo: "Zmień na:",
    forbidden: "Niedozwolona zmiana",
    allowed: "Dozwolone przejścia:",
    none: "Brak dostępnych przejść statusu.",
  },
  en: {
    title: "Listing status",
    subtitle: "Allowed transitions follow agency rules.",
    current: "Current status",
    changeTo: "Change to:",
    forbidden: "Transition not allowed",
    allowed: "Allowed transitions:",
    none: "No status transitions available.",
  },
};

type StatusWorkflowProps = {
  status: string;
  allowed: string[];
  busy?: boolean;
  onChange: (next: string) => void;
};

export function StatusWorkflow({
  status,
  allowed,
  busy,
  onChange,
}: StatusWorkflowProps) {
  const { locale } = useLocale();
  const t = copy(locale, ui);
  const labels = statusLabels(locale);
  const allowedSet = new Set(allowed);

  return (
    <SectionCard
      title={t.title}
      subtitle={t.subtitle}
      action={
        <span
          className={[
            "inline-flex rounded-md px-2 py-0.5 text-xs font-medium",
            statusTone(status),
          ].join(" ")}
        >
          {labels[status as PropertyStatus] ?? status}
        </span>
      }
    >
      <ol className="flex flex-wrap gap-2">
        {STATUS_ORDER.map((s) => {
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
        <p className="mt-3 text-xs text-foreground/45">
          {t.allowed}{" "}
          {allowed.map((s) => labels[s as PropertyStatus] ?? s).join(", ")}
        </p>
      ) : (
        <p className="mt-3 text-xs text-foreground/45">{t.none}</p>
      )}
    </SectionCard>
  );
}
