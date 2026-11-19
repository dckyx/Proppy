/**
 * Dziennik oględzin oferty: kto, kiedy, opinia i propozycja ceny.
 * Każdy wpis ma swój termin w kalendarzu agenta.
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Calendar, Eye, UserPlus } from "@/components/crm/icons";
import { Badge, SectionCard, buttonClass } from "@/components/crm/ui";
import { VIEWING_STATUS_TONES } from "@/components/crm/viewings/viewing-tones";
import { ViewingDialog } from "@/components/crm/viewings/ViewingDialog";
import {
  formatDateTime,
  VIEWING_STATUS_LABELS,
} from "@/lib/crm/pipeline-labels";
import { listViewings, type CrmViewing } from "@/lib/crm/viewings";
import type { ViewingStatus } from "@/types/crm";
import { AnimatePresence } from "motion/react";

type ViewingsManagerProps = {
  propertyId: number;
};

type DialogState =
  { mode: "new" } | { mode: "edit"; viewing: CrmViewing } | null;

export function ViewingsManager({ propertyId }: ViewingsManagerProps) {
  const [items, setItems] = useState<CrmViewing[] | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null);

  useEffect(() => {
    let cancelled = false;
    listViewings({ property: propertyId })
      .then((r) => !cancelled && setItems(r.results))
      .catch(() => !cancelled && setItems([]));
    return () => {
      cancelled = true;
    };
  }, [propertyId]);

  function upsert(saved: CrmViewing) {
    setItems((prev) => {
      const rest = (prev ?? []).filter((v) => v.id !== saved.id);
      return [saved, ...rest].sort((a, b) =>
        b.viewing_date.localeCompare(a.viewing_date),
      );
    });
    setDialog(null);
  }

  return (
    <SectionCard
      title="Oględziny"
      subtitle="Terminy są widoczne w kalendarzu."
      action={
        <button
          type="button"
          onClick={() => setDialog({ mode: "new" })}
          className={buttonClass("secondary", "sm")}
        >
          <UserPlus size={14} strokeWidth={1.75} aria-hidden />
          Nowy oglądający
        </button>
      }
    >
      {items === null ? (
        <p className="text-sm text-foreground/45">Ładowanie…</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-foreground/45">
          Nikt jeszcze nie oglądał tej oferty.
        </p>
      ) : (
        <ul className="divide-y divide-primary/8 rounded-md border border-primary/10">
          {items.map((v) => (
            <li key={v.id} className="animate-row-in">
              <button
                type="button"
                onClick={() => setDialog({ mode: "edit", viewing: v })}
                className="w-full space-y-1 px-3 py-2.5 text-left transition hover:bg-primary/[0.03]"
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">
                    {v.client_name || `Klient #${v.client}`}
                  </span>
                  <Badge
                    tone={
                      VIEWING_STATUS_TONES[v.status as ViewingStatus] ??
                      "neutral"
                    }
                  >
                    {VIEWING_STATUS_LABELS[v.status as ViewingStatus] ??
                      v.status}
                  </Badge>
                </span>
                <span className="flex items-center gap-1.5 text-xs tabular-nums text-foreground/55">
                  <Calendar size={12} strokeWidth={1.75} aria-hidden />
                  {formatDateTime(v.viewing_date)}
                  {v.price_offered != null
                    ? ` · propozycja ${Number(v.price_offered).toLocaleString("pl-PL")} PLN`
                    : ""}
                </span>
                {v.client_feedback ? (
                  <span className="block text-xs italic text-foreground/65">
                    „{v.client_feedback}”
                  </span>
                ) : null}
              </button>
              <Link
                href={`/crm/clients/${v.client}`}
                className="mx-3 mb-2 inline-flex items-center gap-1 text-[11px] text-primary/80 hover:underline"
              >
                <Eye size={11} strokeWidth={1.75} aria-hidden />
                Profil klienta
              </Link>
            </li>
          ))}
        </ul>
      )}

      <AnimatePresence>
        {dialog ? (
          <ViewingDialog
            key="viewing"
            propertyId={propertyId}
            viewing={dialog.mode === "edit" ? dialog.viewing : null}
            onClose={() => setDialog(null)}
            onSaved={upsert}
            onDeleted={(id) => {
              setItems((prev) => (prev ?? []).filter((v) => v.id !== id));
              setDialog(null);
            }}
          />
        ) : null}
      </AnimatePresence>
    </SectionCard>
  );
}
