/**
 * Wspólny nagłówek stron CRM (tytuł, opis, akcje).
 *
 * Opcjonalna ikona Lucide obok tytułu.
 */
"use client";

import type { ReactNode } from "react";
import FadeContent from "@/components/vendor/react-bits/FadeContent";
import type { LucideIcon } from "@/components/crm/icons";

type CrmPageHeaderProps = {
  title: string;
  description?: string;
  actions?: ReactNode;
  icon?: LucideIcon;
};

export function CrmPageHeader({
  title,
  description,
  actions,
  icon: Icon,
}: CrmPageHeaderProps) {
  return (
    <FadeContent>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2.5 font-heading text-2xl font-semibold tracking-tight text-foreground">
            {Icon ? (
              <span className="flex h-9 w-9 items-center justify-center rounded-agency bg-primary/8 text-primary">
                <Icon size={18} strokeWidth={1.75} aria-hidden />
              </span>
            ) : null}
            {title}
          </h1>
          {description ? (
            <p className="max-w-xl text-sm text-foreground/60">{description}</p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </header>
    </FadeContent>
  );
}
