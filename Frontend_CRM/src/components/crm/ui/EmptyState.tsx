/**
 * Pusty stan listy / widoku w CRM (brak rekordów po filtrach).
 *
 * Ikona domyślnie Lucide `List`; można podać własną.
 */
"use client";

import type { LucideIcon } from "@/components/crm/icons";
import { List } from "@/components/crm/icons";

type EmptyStateProps = {
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
  icon?: LucideIcon;
};

export function EmptyState({
  title,
  description,
  action,
  className = "",
  icon: Icon = List,
}: EmptyStateProps) {
  return (
    <div
      className={[
        "animate-fade-in flex flex-col items-center justify-center rounded-agency border border-dashed border-primary/15 bg-background/60 px-6 py-14 text-center",
        className,
      ].join(" ")}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/8 text-primary">
        <Icon size={20} strokeWidth={1.75} aria-hidden />
      </div>
      <h3 className="mt-4 font-heading text-base font-semibold text-foreground">
        {title}
      </h3>
      {description ? (
        <p className="mt-1.5 max-w-sm text-sm text-foreground/55">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
