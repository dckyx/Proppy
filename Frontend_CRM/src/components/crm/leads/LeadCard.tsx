"use client";

import Link from "next/link";
import {
  Building2,
  Loader2,
  Mail,
  Phone,
  UserPlus,
} from "@/components/crm/icons";
import { Avatar, buttonClass, MetaItem } from "@/components/crm/ui";
import {
  LEAD_STATUS_LABELS,
  LEAD_STATUSES,
  leadStatusTone,
} from "@/lib/crm/pipeline-labels";
import type { CrmLead } from "@/lib/crm/leads";
import type { LeadStatus } from "@/types/crm";

/** Kolor paska po lewej stronie karty — status widać bez czytania. */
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
};

export function LeadCard({
  lead,
  busy,
  onStatusChange,
  onConvert,
}: LeadCardProps) {
  const closed = lead.status === "converted" || lead.status === "lost";

  return (
    <article
      className={[
        "rounded-agency border border-l-4 border-primary/10 bg-background p-4 shadow-sm",
        ACCENT[lead.status] ?? "border-l-primary/20",
        lead.status === "lost" ? "opacity-70" : "",
      ].join(" ")}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={lead.name} size="lg" />
          <div className="min-w-0">
            <h3 className="truncate font-medium text-foreground">
              {lead.name}
            </h3>
            <div className="mt-0.5 flex flex-wrap gap-x-4 gap-y-0.5">
              {lead.email ? (
                <MetaItem icon={Mail}>
                  <a
                    href={`mailto:${lead.email}`}
                    className="hover:text-primary hover:underline"
                  >
                    {lead.email}
                  </a>
                </MetaItem>
              ) : null}
              {lead.phone ? (
                <MetaItem icon={Phone}>
                  <a
                    href={`tel:${lead.phone}`}
                    className="hover:text-primary hover:underline"
                  >
                    {lead.phone}
                  </a>
                </MetaItem>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={lead.status}
            disabled={busy || lead.status === "converted"}
            onChange={(e) => onStatusChange(lead.id, e.target.value)}
            aria-label="Status leada"
            className={[
              "cursor-pointer rounded-full border-0 px-3 py-1.5 text-xs font-medium disabled:cursor-default",
              leadStatusTone(lead.status),
            ].join(" ")}
          >
            {LEAD_STATUSES.map((s) => (
              <option key={s} value={s}>
                {LEAD_STATUS_LABELS[s as LeadStatus]}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy || closed}
            onClick={() => onConvert(lead.id)}
            className={buttonClass("secondary", "sm")}
          >
            {busy ? (
              <Loader2
                size={14}
                strokeWidth={1.75}
                className="animate-spin"
                aria-hidden
              />
            ) : (
              <UserPlus size={14} strokeWidth={1.75} aria-hidden />
            )}
            Na klienta
          </button>
        </div>
      </div>

      {lead.message ? (
        <blockquote className="mt-3 rounded-md bg-primary/[0.04] px-3 py-2.5 text-sm leading-relaxed text-foreground/75">
          {lead.message}
        </blockquote>
      ) : null}

      <div className="mt-3 flex items-center gap-1.5 text-xs text-foreground/55">
        <Building2
          size={13}
          strokeWidth={1.75}
          aria-hidden
          className="text-foreground/35"
        />
        Dotyczy oferty:
        <Link
          href={`/crm/properties/${lead.property}`}
          className="truncate font-medium text-primary hover:underline"
        >
          {lead.property_title || `#${lead.property}`}
        </Link>
      </div>
    </article>
  );
}
