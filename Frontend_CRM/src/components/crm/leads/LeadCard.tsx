"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Building2,
  CalendarCheck,
  Check,
  Loader2,
  Mail,
  Phone,
  Trash2,
  RotateCcw,
  UserPlus,
  X,
} from "@/components/crm/icons";
import { Avatar, buttonClass } from "@/components/crm/ui";
import type { CrmLead } from "@/lib/crm/leads";

/** Kolejne etapy obsługi leada, od zgłoszenia do oceny */
const STEPS = [
  { value: "new", label: "Nowy" },
  { value: "contacted", label: "Kontakt" },
  { value: "qualified", label: "Zakwalif." },
] as const;

const SOURCE_LABELS: Record<string, string> = {
  phone: "Telefon",
  office: "W biurze",
  other: "Ręcznie",
};

/** Kolor paska po lewej stronie karty, dzięki temu status widać bez czytania */
const ACCENT: Record<string, string> = {
  new: "border-l-accent",
  contacted: "border-l-sky-400",
  qualified: "border-l-emerald-400",
  converted: "border-l-emerald-600/50",
  lost: "border-l-red-300",
};

type LeadCardProps = {
  lead: CrmLead;
  busy: boolean;
  onStatusChange: (id: number, status: string) => void;
  onConvert: (id: number) => void;
  onSchedule: (lead: CrmLead) => void;
  onDelete: (lead: CrmLead) => void;
};

/** Pasek etapów: kliknij etap, żeby oznaczyć, na którym jest lead */
function StatusSteps({
  status,
  disabled,
  onChange,
}: {
  status: string;
  disabled: boolean;
  onChange: (next: string) => void;
}) {
  const current = STEPS.findIndex((s) => s.value === status);
  return (
    <ol className="flex items-center" aria-label="Etap leada">
      {STEPS.map((step, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={step.value} className="flex items-center">
            {i > 0 ? (
              <span
                aria-hidden
                className={[
                  "mx-0.5 h-px w-2.5",
                  i <= current ? "bg-primary/40" : "bg-primary/15",
                ].join(" ")}
              />
            ) : null}
            <button
              type="button"
              disabled={disabled || active}
              aria-current={active ? "step" : undefined}
              onClick={() => onChange(step.value)}
              className={[
                "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] transition-colors disabled:cursor-default",
                active
                  ? "border-primary bg-primary text-background font-medium"
                  : done
                    ? "border-primary/30 bg-primary/10 text-primary hover:border-primary/60"
                    : "border-primary/15 text-foreground/55 hover:border-primary/40 hover:text-primary",
              ].join(" ")}
            >
              {done ? <Check size={11} strokeWidth={2.5} aria-hidden /> : null}
              {step.label}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export function LeadCard({
  lead,
  busy,
  onStatusChange,
  onConvert,
  onSchedule,
  onDelete,
}: LeadCardProps) {
  const converted = lead.status === "converted";
  const lost = lead.status === "lost";
  const [open, setOpen] = useState(false);
  const iconBtn =
    "inline-flex h-8 w-8 items-center justify-center rounded-agency text-foreground/55 transition-colors hover:bg-primary/5 hover:text-primary disabled:pointer-events-none disabled:opacity-40";

  return (
    <article
      className={[
        "rounded-agency border border-l-4 border-primary/10 bg-background px-3 py-2.5 transition-colors hover:border-primary/25",
        ACCENT[lead.status] ?? "border-l-primary/20",
        lost ? "opacity-70" : "",
      ].join(" ")}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-1 basis-72 items-center gap-3">
          <Avatar name={lead.name} size="md" />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2">
              <h3 className="shrink-0 text-sm font-medium text-foreground">
                {lead.name}
              </h3>
              {lead.source && lead.source !== "website" ? (
                <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                  {SOURCE_LABELS[lead.source] ?? lead.source}
                </span>
              ) : null}
              <Link
                href={`/crm/properties/${lead.property}`}
                title={lead.property_title ?? undefined}
                className="flex min-w-0 items-center gap-1 text-xs text-foreground/50 hover:text-primary"
              >
                <Building2 size={12} strokeWidth={1.75} aria-hidden className="shrink-0" />
                <span className="truncate">
                  {lead.property_title || `Oferta #${lead.property}`}
                </span>
              </Link>
              {lead.agent_name ? (
                <span
                  className="hidden shrink-0 text-xs text-foreground/45 md:inline"
                  title="Opiekun oferty, do którego przypisany jest lead"
                >
                  · opiekun: {lead.agent_name}
                </span>
              ) : null}
            </div>
            <div className="mt-0.5 flex min-w-0 items-center gap-3 text-xs text-foreground/60">
              {lead.email ? (
                <a
                  href={`mailto:${lead.email}`}
                  className="inline-flex shrink-0 items-center gap-1 hover:text-primary hover:underline"
                >
                  <Mail size={12} strokeWidth={1.75} aria-hidden />
                  {lead.email}
                </a>
              ) : null}
              {lead.phone ? (
                <a
                  href={`tel:${lead.phone}`}
                  className="inline-flex shrink-0 items-center gap-1 hover:text-primary hover:underline"
                >
                  <Phone size={12} strokeWidth={1.75} aria-hidden />
                  {lead.phone}
                </a>
              ) : null}
              {lead.message ? (
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpen((v) => !v)}
                  title={open ? "Zwiń wiadomość" : "Pokaż całą wiadomość"}
                  className="min-w-0 truncate text-left italic text-foreground/45 hover:text-foreground/70"
                >
                  „{lead.message}”
                </button>
              ) : null}
            </div>
          </div>
        </div>

        <div className="ml-auto flex items-center gap-2">
          {busy ? (
            <Loader2
              size={15}
              strokeWidth={1.75}
              className="animate-spin text-foreground/40"
              aria-hidden
            />
          ) : null}
          {converted ? (
            <>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                <Check size={11} strokeWidth={2.5} aria-hidden />
                Klient
              </span>
              {lead.client ? (
                <Link
                  href={`/crm/clients/${lead.client}`}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Otwórz
                </Link>
              ) : null}
              <button
                type="button"
                disabled={busy}
                onClick={() => onDelete(lead)}
                className={`${iconBtn} hover:!bg-red-50 hover:!text-red-700`}
                title="Usuń zrealizowany lead"
                aria-label="Usuń zrealizowany lead"
              >
                <Trash2 size={15} strokeWidth={1.75} aria-hidden />
              </button>
            </>
          ) : lost ? (
            <>
              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-800">
                <X size={11} strokeWidth={2.5} aria-hidden />
                Utracony
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => onStatusChange(lead.id, "new")}
                className={iconBtn}
                title="Przywróć lead"
                aria-label="Przywróć lead"
              >
                <RotateCcw size={15} strokeWidth={1.75} aria-hidden />
              </button>
            </>
          ) : (
            <StatusSteps
              status={lead.status}
              disabled={busy}
              onChange={(next) => onStatusChange(lead.id, next)}
            />
          )}

          {lost ? null : (
            <div className="flex items-center gap-0.5 border-l border-primary/10 pl-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => onSchedule(lead)}
                className={buttonClass("primary", "sm")}
                title="Umów spotkanie"
              >
                <CalendarCheck size={14} strokeWidth={1.75} aria-hidden />
                <span className="hidden xl:inline">Umów spotkanie</span>
                <span className="sr-only xl:hidden">Umów spotkanie</span>
              </button>
              {converted ? null : (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onConvert(lead.id)}
                    className={iconBtn}
                    title="Zamień na klienta"
                    aria-label="Zamień na klienta"
                  >
                    <UserPlus size={15} strokeWidth={1.75} aria-hidden />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onStatusChange(lead.id, "lost")}
                    className={`${iconBtn} hover:!bg-red-50 hover:!text-red-700`}
                    title="Oznacz jako utracony"
                    aria-label="Oznacz jako utracony"
                  >
                    <X size={15} strokeWidth={1.75} aria-hidden />
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {open && lead.message ? (
        <p className="mt-2 rounded-md bg-primary/[0.04] px-3 py-2 text-sm leading-relaxed text-foreground/75">
          {lead.message}
        </p>
      ) : null}
    </article>
  );
}
