"use client";

import Link from "next/link";
import { Building2, Check, Trash2, User } from "@/components/crm/icons";
import { Badge } from "@/components/crm/ui";
import type { CrmTask } from "@/lib/crm/tasks";
import { dueLabel } from "@/lib/crm/task-groups";

type TaskItemProps = {
  task: CrmTask;
  busy: boolean;
  onToggle: (task: CrmTask) => void;
  onDelete: (id: number) => void;
};

/** Jeden wiersz zadania: pole ukończenia, tytuł, termin i powiązania. */
export function TaskItem({ task, busy, onToggle, onDelete }: TaskItemProps) {
  const due = dueLabel(task);
  const overdue = due?.tone === "danger";

  return (
    <div
      className={[
        "group flex items-start gap-3 rounded-agency border border-l-4 bg-background px-4 py-3 shadow-sm transition-colors hover:border-primary/20",
        overdue
          ? "border-primary/10 border-l-red-400"
          : "border-primary/10 border-l-transparent",
        task.is_completed ? "opacity-65" : "",
      ].join(" ")}
    >
      <button
        type="button"
        disabled={busy}
        onClick={() => onToggle(task)}
        aria-label={
          task.is_completed ? "Oznacz jako otwarte" : "Oznacz jako ukończone"
        }
        className={[
          "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition",
          task.is_completed
            ? "border-emerald-500 bg-emerald-500 text-white"
            : "border-primary/30 hover:border-emerald-500",
        ].join(" ")}
      >
        {task.is_completed ? (
          <Check size={12} strokeWidth={3} aria-hidden />
        ) : null}
      </button>

      <div className="min-w-0 flex-1">
        <p
          className={[
            "text-sm font-medium",
            task.is_completed
              ? "text-foreground/50 line-through"
              : "text-foreground",
          ].join(" ")}
        >
          {task.title}
        </p>

        {due || task.client || task.property ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            {due ? <Badge tone={due.tone}>{due.text}</Badge> : null}
            {task.client ? (
              <Link
                href={`/crm/clients/${task.client}`}
                className="inline-flex items-center gap-1 text-xs text-foreground/60 hover:text-primary hover:underline"
              >
                <User size={12} strokeWidth={1.75} aria-hidden />
                {task.client_name || `Klient #${task.client}`}
              </Link>
            ) : null}
            {task.property ? (
              <Link
                href={`/crm/properties/${task.property}`}
                className="inline-flex min-w-0 items-center gap-1 text-xs text-foreground/60 hover:text-primary hover:underline"
              >
                <Building2
                  size={12}
                  strokeWidth={1.75}
                  aria-hidden
                  className="shrink-0"
                />
                <span className="truncate">
                  {task.property_title || `Oferta #${task.property}`}
                </span>
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>

      <button
        type="button"
        disabled={busy}
        onClick={() => onDelete(task.id)}
        aria-label="Usuń zadanie"
        className="rounded-md p-1.5 text-foreground/35 transition hover:bg-red-50 hover:text-red-600 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
      >
        <Trash2 size={15} strokeWidth={1.75} aria-hidden />
      </button>
    </div>
  );
}
