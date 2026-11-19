/**
 * Wskaźniki ładowania dla stron i tabel CRM.
 *
 * LoadingState — blok tekstowy; Skeleton / TableSkeleton — placeholdery układu.
 */
"use client";

import { copy, useLocale } from "@/lib/i18n";

type LoadingStateProps = {
  label?: string;
  className?: string;
};

export function LoadingState({ label, className = "" }: LoadingStateProps) {
  const t = useLoadingCopy();
  const text = label ?? t.loading;
  return (
    <div
      className={[
        "animate-fade-in flex items-center justify-center gap-3 rounded-agency border border-primary/10 bg-background px-6 py-12 text-sm text-foreground/55",
        className,
      ].join(" ")}
      role="status"
      aria-live="polite"
    >
      <span
        aria-hidden
        className="h-4 w-4 animate-spin rounded-full border-2 border-primary/20 border-t-primary"
      />
      {text}
    </div>
  );
}

type SkeletonProps = {
  className?: string;
};

function useLoadingCopy() {
  const { locale } = useLocale();
  return copy(locale, {
    pl: { loading: "Ładowanie…", list: "Ładowanie listy" },
    en: { loading: "Loading…", list: "Loading list" },
  });
}

function Skeleton({ className = "" }: SkeletonProps) {
  return (
    <div
      className={["animate-pulse rounded-agency bg-primary/8", className].join(
        " ",
      )}
    />
  );
}

/** Szkielet tabeli podczas pobierania listy z API. */
export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="overflow-hidden rounded-agency border border-primary/10 bg-background">
      <div className="grid grid-cols-4 gap-3 border-b border-primary/8 bg-primary/[0.03] px-4 py-3">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-3 w-16" />
        <Skeleton className="h-3 w-14 justify-self-end" />
      </div>
      <div className="divide-y divide-primary/8">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="grid grid-cols-4 gap-3 px-4 py-3.5">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-3.5 w-36" />
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-3.5 w-12 justify-self-end" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Szkielet listy kart (leady, zadania) podczas pobierania danych. */
export function CardListSkeleton({ count = 4 }: { count?: number }) {
  const t = useLoadingCopy();
  return (
    <div className="space-y-3" role="status" aria-label={t.list}>
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-agency border border-primary/10 bg-background p-4"
        >
          <div className="flex items-center gap-3">
            <Skeleton className="h-11 w-11 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-40" />
              <Skeleton className="h-3 w-56" />
            </div>
          </div>
          <Skeleton className="mt-4 h-12 w-full" />
        </div>
      ))}
    </div>
  );
}

/** Szkielet siatki kart z miniaturą (lista ofert). */
export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  const t = useLoadingCopy();
  return (
    <div
      className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
      role="status"
      aria-label={t.list}
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="overflow-hidden rounded-agency border border-primary/10 bg-background"
        >
          <Skeleton className="aspect-[16/10] w-full rounded-none" />
          <div className="space-y-2.5 p-4">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3 w-32" />
          </div>
        </div>
      ))}
    </div>
  );
}
