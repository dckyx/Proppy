/**
 * Tabela danych w panelu CRM z obsługą stanów ładowania i pustej listy.
 *
 * Na szerokim ekranie to zwykła tabela. Na telefonie każdy wiersz zamienia się
 * w kartę: pierwsza kolumna jako tytuł, pozostałe jako pary „nagłówek – wartość”,
 * a kolumny bez nagłówka (np. przyciski akcji) trafiają do prawego górnego rogu.
 */
"use client";

import type { KeyboardEvent, ReactNode } from "react";
import type { LucideIcon } from "@/components/crm/icons";
import { EmptyState } from "@/components/crm/ui/EmptyState";
import { TableSkeleton } from "@/components/crm/ui/LoadingState";
import { copy, useLocale } from "@/lib/i18n";

export type DataTableColumn<T> = {
  key: string;
  header: string;
  className?: string;
  cell: (row: T) => ReactNode;
};

type DataTableProps<T> = {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  emptyIcon?: LucideIcon;
  onRowClick?: (row: T) => void;
};

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading = false,
  emptyTitle,
  emptyDescription,
  emptyAction,
  emptyIcon,
  onRowClick,
}: DataTableProps<T>) {
  const { locale } = useLocale();
  const t = copy(locale, {
    pl: {
      emptyTitle: "Brak danych",
      emptyDescription: "Nie znaleziono rekordów spełniających kryteria.",
    },
    en: {
      emptyTitle: "No data",
      emptyDescription: "No records match the current filters.",
    },
  });
  const resolvedTitle = emptyTitle ?? t.emptyTitle;
  const resolvedDescription = emptyDescription ?? t.emptyDescription;
  if (loading) return <TableSkeleton rows={6} />;

  if (rows.length === 0) {
    return (
      <EmptyState
        title={resolvedTitle}
        description={resolvedDescription}
        action={emptyAction}
        icon={emptyIcon}
      />
    );
  }

  // Kolumny bez nagłówka to akcje; pierwsza z nagłówkiem jest tytułem karty.
  const titleColumn = columns.find((c) => c.header) ?? columns[0];
  const actionColumns = columns.filter((c) => !c.header);
  const detailColumns = columns.filter((c) => c.header && c !== titleColumn);

  function rowProps(row: T) {
    if (!onRowClick) return {};
    return {
      tabIndex: 0,
      onClick: () => onRowClick(row),
      onKeyDown: (e: KeyboardEvent) => {
        if (e.key === "Enter") onRowClick(row);
      },
    };
  }

  return (
    <>
      {/* Telefon: karty */}
      <ul className="space-y-2.5 md:hidden">
        {rows.map((row, index) => (
          <li
            key={rowKey(row)}
            {...rowProps(row)}
            style={{ animationDelay: `${Math.min(index, 10) * 30}ms` }}
            className={[
              "animate-row-in rounded-agency border border-primary/10 bg-background p-4 shadow-sm",
              onRowClick ? "cursor-pointer active:bg-primary/[0.03]" : "",
            ].join(" ")}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">{titleColumn.cell(row)}</div>
              {actionColumns.length > 0 ? (
                <div className="flex shrink-0 items-center gap-2">
                  {actionColumns.map((c) => (
                    <div key={c.key}>{c.cell(row)}</div>
                  ))}
                </div>
              ) : null}
            </div>
            {detailColumns.length > 0 ? (
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-primary/8 pt-3">
                {detailColumns.map((c) => (
                  <div key={c.key} className="min-w-0">
                    <dt className="text-[10px] font-medium uppercase tracking-wide text-foreground/40">
                      {c.header}
                    </dt>
                    <dd className="mt-0.5 text-sm">{c.cell(row)}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </li>
        ))}
      </ul>

      {/* Komputer: tabela */}
      <div className="hidden overflow-hidden rounded-agency border border-primary/10 bg-background shadow-sm md:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-primary/10 bg-primary/[0.03] text-[11px] font-semibold uppercase tracking-wide text-foreground/45">
                {columns.map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    className={["px-4 py-3", col.className ?? ""].join(" ")}
                  >
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-primary/8">
              {rows.map((row, index) => (
                <tr
                  key={rowKey(row)}
                  {...rowProps(row)}
                  style={{ animationDelay: `${Math.min(index, 10) * 30}ms` }}
                  className={[
                    "animate-row-in transition-colors",
                    onRowClick
                      ? "cursor-pointer hover:bg-primary/[0.04] focus-visible:bg-primary/[0.04]"
                      : "hover:bg-primary/[0.02]",
                  ].join(" ")}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={[
                        "px-4 py-3.5 align-middle",
                        col.className ?? "",
                      ].join(" ")}
                    >
                      {col.cell(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
