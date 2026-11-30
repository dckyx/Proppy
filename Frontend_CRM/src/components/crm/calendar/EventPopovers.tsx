/** Okienka ze szczegółami spotkania i zadania w kalendarzu */
"use client";

import { useEffect } from "react";
import { Check, Download, MapPin, Pencil, Trash2, X } from "@/components/crm/icons";
import { buttonClass } from "@/components/crm/ui";
import { EVENT_STYLE } from "@/components/crm/calendar/calendar-utils";
import type { CrmAppointment } from "@/lib/crm/appointments";
import type { CrmTask } from "@/lib/crm/tasks";

export function AppointmentPopover({
  appt,
  rect,
  editable,
  onClose,
  onOpen,
  onDelete,
  onExport,
}: {
  appt: CrmAppointment;
  rect: DOMRect;
  editable: boolean;
  onClose: () => void;
  onOpen: () => void;
  onDelete: () => void;
  onExport: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const style = EVENT_STYLE[appt.meeting_type] ?? EVENT_STYLE.other;
  const Icon = style.icon;
  const st = new Date(appt.start_time);
  const en = new Date(appt.end_time);
  const W = 320;
  const vw = typeof window === "undefined" ? 1200 : window.innerWidth;
  const vh = typeof window === "undefined" ? 800 : window.innerHeight;
  // okienko pokazujemy obok kafelka (po prawej, a gdy brak miejsca, to po lewej), w granicach ekranu
  let left = rect.right + 8;
  if (left + W > vw - 8) left = Math.max(8, rect.left - W - 8);
  const top = Math.min(Math.max(8, rect.top), Math.max(8, vh - 340));
  const rows: [string, string | null | undefined][] = [
    ["Klient", appt.client_name || appt.contact_name],
    ["Oferta", appt.property_title],
    ["Agent", appt.agent_name],
    [
      "Zaproszeni",
      appt.attendee_names && appt.attendee_names.length
        ? appt.attendee_names.join(", ")
        : null,
    ],
    ["Telefon", appt.contact_phone],
    ["Notatka", appt.description],
  ];

  return (
    <div className="fixed inset-0 z-50" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Szczegóły spotkania"
        onClick={(e) => e.stopPropagation()}
        className="absolute space-y-3 rounded-agency border border-primary/15 bg-background p-4 shadow-xl"
        style={{ left, top, width: W, maxWidth: "calc(100vw - 16px)" }}
      >
        <div className="flex items-start gap-2">
          <span className={`mt-1 h-3 w-3 shrink-0 rounded-sm ${style.dot}`} aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <Icon size={14} aria-hidden />
              {style.label}
              {appt.status === "cancelled" ? " (anulowane)" : ""}
            </p>
            <p className="text-xs text-foreground/60">
              {st.toLocaleDateString("pl-PL", {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
              ,{" "}
              {st.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })}
              –{en.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zamknij"
            className="rounded p-1 text-foreground/50 hover:bg-primary/5"
          >
            <X size={16} aria-hidden />
          </button>
        </div>
        {appt.address ? (
          <p className="flex items-start gap-1.5 text-xs text-foreground/70">
            <MapPin size={13} className="mt-0.5 shrink-0" aria-hidden />
            {appt.address}
          </p>
        ) : null}
        <dl className="space-y-1 text-xs">
          {rows
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k} className="flex gap-2">
                <dt className="w-20 shrink-0 text-foreground/50">{k}</dt>
                <dd className="min-w-0 flex-1 break-words text-foreground">{v}</dd>
              </div>
            ))}
        </dl>
        <div className="flex flex-wrap gap-2 pt-1">
          <button type="button" onClick={onOpen} className={buttonClass("primary", "sm")}>
            <Pencil size={14} aria-hidden />
            {editable ? "Edytuj" : "Szczegóły"}
          </button>
          <button type="button" onClick={onExport} className={buttonClass("secondary", "sm")}>
            <Download size={14} aria-hidden />
            Do kalendarza
          </button>
          {editable ? (
            <button type="button" onClick={onDelete} className={buttonClass("ghost", "sm")}>
              <Trash2 size={14} aria-hidden />
              Usuń
            </button>
          ) : null}
        </div>
        {editable ? (
          <p className="text-[11px] text-foreground/45">
            Przeciągnij kafelek, aby zmienić godzinę lub dzień; dolna krawędź zmienia długość.
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function TaskPopover({
  task,
  rect,
  editable,
  onClose,
  onToggle,
  onDelete,
}: {
  task: CrmTask;
  rect: DOMRect;
  editable: boolean;
  onClose: () => void;
  onToggle: () => void;
  onDelete: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const W = 320;
  const vw = typeof window === "undefined" ? 1200 : window.innerWidth;
  const vh = typeof window === "undefined" ? 800 : window.innerHeight;
  let left = rect.right + 8;
  if (left + W > vw - 8) left = Math.max(8, rect.left - W - 8);
  const top = Math.min(Math.max(8, rect.top), Math.max(8, vh - 300));
  const due = task.due_date ? new Date(task.due_date) : null;
  const rows: [string, string | null | undefined][] = [
    ["Klient", task.client_name],
    ["Oferta", task.property_title],
    ["Agent", task.agent_name],
    ["Opis", task.description],
  ];

  return (
    <div className="fixed inset-0 z-50" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Szczegóły zadania"
        onClick={(e) => e.stopPropagation()}
        className="absolute space-y-3 rounded-agency border border-primary/15 bg-background p-4 shadow-xl"
        style={{ left, top, width: W, maxWidth: "calc(100vw - 16px)" }}
      >
        <div className="flex items-start gap-2">
          <span className="mt-1 h-3 w-3 shrink-0 rounded-sm bg-amber-500" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className={`text-sm font-semibold text-foreground ${task.is_completed ? "line-through opacity-60" : ""}`}>
              {task.title}
            </p>
            <p className="text-xs text-foreground/60">
              Zadanie{task.is_completed ? " (wykonane)" : ""}
              {due
                ? ` · ${due.toLocaleDateString("pl-PL", { weekday: "long", day: "numeric", month: "long" })}, ${due.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })}`
                : ""}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Zamknij" className="rounded p-1 text-foreground/50 hover:bg-primary/5">
            <X size={16} aria-hidden />
          </button>
        </div>
        <dl className="space-y-1 text-xs">
          {rows
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k} className="flex gap-2">
                <dt className="w-16 shrink-0 text-foreground/50">{k}</dt>
                <dd className="min-w-0 flex-1 break-words text-foreground">{v}</dd>
              </div>
            ))}
        </dl>
        {editable ? (
          <>
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" onClick={onToggle} className={buttonClass("primary", "sm")}>
                <Check size={14} aria-hidden />
                {task.is_completed ? "Wznów" : "Oznacz jako wykonane"}
              </button>
              <button type="button" onClick={onDelete} className={buttonClass("ghost", "sm")}>
                <Trash2 size={14} aria-hidden />
                Usuń
              </button>
            </div>
            <p className="text-[11px] text-foreground/45">
              Przeciągnij zadanie, aby zmienić godzinę lub dzień.
            </p>
          </>
        ) : null}
      </div>
    </div>
  );
}
