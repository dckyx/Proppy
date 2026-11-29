"use client";

/**
 * Status oferty: aktualny stan i przyciski zmiany. Pokazujemy tylko statusy dozwolone
 * z obecnego stanu (dane z API); dla sprzedaży jest „Sprzedana”, dla wynajmu „Wynajęta”.
 */

import { useState } from "react";
import { STATUS_STYLES } from "@/components/crm/properties/PropertyStatusBadge";
import {
  StatusConfirmDialog,
  needsStatusConfirm,
} from "@/components/crm/properties/StatusConfirmDialog";
import { STATUS_ORDER, statusLabels } from "@/lib/crm/property-labels";
import { useLocale } from "@/lib/i18n";
import type { PropertyStatus } from "@/types";

const HINTS: Record<string, string> = {
  draft: "Wersja robocza, jeszcze nie w obiegu.",
  active: "Oferta w obiegu, można umawiać oględziny.",
  reserved: "Klient zarezerwował ofertę, sprzedaż w toku.",
  sold: "Sprzedana. Możesz ją przywrócić jako aktywną.",
  rented: "Wynajęta. Możesz ją przywrócić jako aktywną.",
  archived: "W archiwum, poza listą aktywnych ofert.",
};

type StatusWorkflowProps = {
  status: string;
  allowed: string[];
  busy?: boolean;
  /** Nazwa oferty do okna potwierdzenia. */
  title?: string;
  /** Który status końcowy ma sens dla oferty: sprzedaż albo wynajem. */
  finalStatus?: "sold" | "rented";
  /** Braki blokujące aktywację szkicu (np. „cena”); puste = oferta kompletna. */
  missing?: string[];
  className?: string;
  /** Panel dosunięty do belki zakładek (bez górnych zaokrągleń). */
  attached?: boolean;
  onChange: (next: string) => void;
};

export function StatusWorkflow({
  status,
  allowed,
  busy,
  title,
  finalStatus = "sold",
  missing = [],
  className = "",
  attached,
  onChange,
}: StatusWorkflowProps) {
  const { locale } = useLocale();
  const labels = statusLabels(locale);
  const [pending, setPending] = useState<string | null>(null);
  const allowedSet = new Set(allowed);

  // Statusy do wyboru: dozwolone przejścia bez „obcego” statusu końcowego
  // (oferta sprzedaży nie ma „Wynajęta” i odwrotnie).
  const hidden = finalStatus === "sold" ? "rented" : "sold";
  const choices = STATUS_ORDER.filter(
    (s) => s !== status && s !== hidden && allowedSet.has(s),
  );

  const current = STATUS_STYLES[status] ?? STATUS_STYLES.draft;
  const CurrentIcon = current.icon;

  function choose(next: string) {
    if (busy || next === status) return;
    if (needsStatusConfirm(next)) setPending(next);
    else onChange(next);
  }

  return (
    <section
      aria-label="Status oferty"
      className={[
        "relative overflow-hidden rounded-agency border border-l-4 bg-background p-5 shadow-sm transition-colors duration-500 motion-reduce:transition-none",
        current.panel,
        current.bar,
        attached ? "rounded-t-none border-t-0" : "",
        className,
      ].join(" ")}
    >
      <span
        aria-hidden
        className={[
          "pointer-events-none absolute inset-0 transition-colors duration-500 motion-reduce:transition-none",
          current.tint,
        ].join(" ")}
      />
      <div className="relative">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <span
            className={[
              "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-sm",
              current.solid,
            ].join(" ")}
          >
            <CurrentIcon size={22} strokeWidth={2} aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-foreground/40">
              Status oferty
            </p>
            <p className="font-heading text-xl font-semibold leading-tight text-foreground">
              {labels[status as PropertyStatus] ?? status}
            </p>
            <p className="mt-0.5 text-xs text-foreground/55">
              {HINTS[status] ?? ""}
            </p>
          </div>
        </div>

      </div>

      {status === "draft" ? (
        <div className="mt-4 rounded-xl border border-slate-400/30 bg-background/80 px-4 py-3">
          <p className="text-sm font-semibold text-foreground">
            To jest szkic oferty
          </p>
          <p className="mt-0.5 text-xs text-foreground/60">
            Uzupełnij ofertę (cena, powierzchnia, opis, zdjęcia i parametry), a
            potem ustaw status „Aktywna”.
          </p>
          {missing.length > 0 ? (
            <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-foreground/60">
              Brakuje:
              {missing.map((m) => (
                <span
                  key={m}
                  className="rounded-full bg-amber-500/15 px-2 py-0.5 font-medium text-amber-900"
                >
                  {m}
                </span>
              ))}
            </p>
          ) : (
            <p className="mt-2 text-xs font-medium text-emerald-700">
              Wszystko uzupełnione, możesz ustawić status „Aktywna”.
            </p>
          )}
        </div>
      ) : null}

      {choices.length > 0 ? (
        <div className="mt-5 border-t border-primary/8 pt-4">
          <p className="mb-2.5 text-xs font-medium text-foreground/50">
            Zmień status na:
          </p>
          <div className="flex flex-wrap gap-2">
            {choices.map((s) => {
              const st = STATUS_STYLES[s] ?? STATUS_STYLES.draft;
              const Icon = st.icon;
              // Ze szkicu nie przejdziemy dalej (poza archiwum), dopóki brakuje danych.
              const blocked =
                status === "draft" && missing.length > 0 && s !== "archived";
              return (
                <button
                  key={s}
                  type="button"
                  disabled={busy || blocked}
                  title={
                    blocked
                      ? `Najpierw uzupełnij: ${missing.join(", ")}`
                      : undefined
                  }
                  onClick={() => choose(s)}
                  className={[
                    "inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold ring-1 ring-inset transition hover:-translate-y-px hover:shadow-md hover:brightness-95 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0 disabled:hover:shadow-none motion-reduce:transition-none motion-reduce:hover:translate-y-0",
                    st.soft,
                  ].join(" ")}
                >
                  <Icon size={16} strokeWidth={2.25} aria-hidden />
                  {labels[s as PropertyStatus] ?? s}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <p className="mt-4 border-t border-primary/8 pt-4 text-xs text-foreground/50">
          Brak dostępnych zmian statusu.
        </p>
      )}

      </div>

      <StatusConfirmDialog
        next={pending}
        title={title}
        busy={busy}
        onCancel={() => setPending(null)}
        onConfirm={() => {
          const next = pending;
          setPending(null);
          if (next) onChange(next);
        }}
      />
    </section>
  );
}
