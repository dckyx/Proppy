/**
 * Oglądane nieruchomości kupującego: co ma zaplanowane i co już widział
 * (z opinią i ewentualną propozycją ceny).
 */
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Calendar, Clock, Eye, Pencil, Plus } from "@/components/crm/icons";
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

type DialogState =
  { mode: "new" } | { mode: "edit"; viewing: CrmViewing } | null;

function isUpcoming(v: CrmViewing, now: number) {
  return v.status === "scheduled" && new Date(v.viewing_date).getTime() >= now;
}

export function ClientViewingsSection({ clientId }: { clientId: number }) {
  const [viewings, setViewings] = useState<CrmViewing[] | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;
    listViewings({ client: clientId })
      .then((r) => !cancelled && setViewings(r.results))
      .catch(() => !cancelled && setViewings([]));
    return () => {
      cancelled = true;
    };
  }, [clientId]);

  const { upcoming, history } = useMemo(() => {
    const all = viewings ?? [];
    const byDate = (a: CrmViewing, b: CrmViewing) =>
      a.viewing_date.localeCompare(b.viewing_date);
    return {
      upcoming: all.filter((v) => isUpcoming(v, now)).sort(byDate),
      history: all
        .filter((v) => !isUpcoming(v, now))
        .sort((a, b) => byDate(b, a)),
    };
  }, [viewings, now]);

  const viewedCount = new Set(history.map((v) => v.property)).size;

  return (
    <SectionCard
      title="Oglądane nieruchomości"
      subtitle={
        viewings
          ? `Zaplanowane: ${upcoming.length} · obejrzane oferty: ${viewedCount}`
          : undefined
      }
      action={
        <button
          type="button"
          onClick={() => setDialog({ mode: "new" })}
          className={buttonClass("secondary", "sm")}
        >
          <Plus size={14} strokeWidth={1.75} aria-hidden />
          Umów oglądanie
        </button>
      }
    >
      <AnimatePresence>
        {dialog ? (
          <ViewingDialog
            key="viewing"
            clientId={clientId}
            viewing={dialog.mode === "edit" ? dialog.viewing : null}
            onClose={() => setDialog(null)}
            onSaved={(saved) => {
              setViewings((prev) => [
                saved,
                ...(prev ?? []).filter((v) => v.id !== saved.id),
              ]);
              setDialog(null);
            }}
            onDeleted={(id) => {
              setViewings((prev) => (prev ?? []).filter((v) => v.id !== id));
              setDialog(null);
            }}
          />
        ) : null}
      </AnimatePresence>

      {viewings === null ? (
        <p className="text-sm text-foreground/45">Ładowanie…</p>
      ) : viewings.length === 0 ? (
        <p className="text-sm text-foreground/50">
          Klient nie oglądał jeszcze żadnej nieruchomości.
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <ViewingList
            title="Ogląda (zaplanowane)"
            icon={Calendar}
            items={upcoming}
            empty="Brak zaplanowanych wizyt."
            onEdit={(viewing) => setDialog({ mode: "edit", viewing })}
          />
          <ViewingList
            title="Obejrzane"
            icon={Clock}
            items={history}
            empty="Brak odbytych wizyt."
            onEdit={(viewing) => setDialog({ mode: "edit", viewing })}
          />
        </div>
      )}
    </SectionCard>
  );
}

type ViewingListProps = {
  title: string;
  icon: typeof Eye;
  items: CrmViewing[];
  empty: string;
  onEdit: (viewing: CrmViewing) => void;
};

function ViewingList({
  title,
  icon: Icon,
  items,
  empty,
  onEdit,
}: ViewingListProps) {
  return (
    <div>
      <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-foreground/50">
        <Icon size={14} strokeWidth={1.75} aria-hidden />
        {title}
      </h3>
      {items.length === 0 ? (
        <p className="text-sm text-foreground/45">{empty}</p>
      ) : (
        <ul className="divide-y divide-primary/8 rounded-md border border-primary/10">
          {items.map((v) => (
            <li key={v.id} className="animate-row-in space-y-1 px-3 py-2.5">
              <div className="flex items-start justify-between gap-2">
                <Link
                  href={`/crm/properties/${v.property}`}
                  className="text-sm font-medium text-foreground hover:text-primary hover:underline"
                >
                  {v.property_title || `Oferta #${v.property}`}
                </Link>
                <span className="flex shrink-0 items-center gap-1.5">
                  <Badge
                    tone={
                      VIEWING_STATUS_TONES[v.status as ViewingStatus] ??
                      "neutral"
                    }
                  >
                    {VIEWING_STATUS_LABELS[v.status as ViewingStatus] ??
                      v.status}
                  </Badge>
                  <button
                    type="button"
                    onClick={() => onEdit(v)}
                    aria-label="Edytuj oględziny"
                    className="rounded p-1 text-foreground/40 transition hover:bg-primary/8 hover:text-primary"
                  >
                    <Pencil size={13} strokeWidth={1.75} aria-hidden />
                  </button>
                </span>
              </div>
              <p className="text-xs tabular-nums text-foreground/55">
                {formatDateTime(v.viewing_date)}
                {v.price_offered != null
                  ? ` · propozycja ${Number(v.price_offered).toLocaleString("pl-PL")} PLN`
                  : ""}
              </p>
              {v.client_feedback ? (
                <p className="text-xs italic text-foreground/65">
                  „{v.client_feedback}”
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
