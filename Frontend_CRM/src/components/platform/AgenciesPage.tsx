/** Biura: wyszukiwanie, filtry, sortowanie, eksport CSV, lista i panel ze szczegółami */
"use client";

import {
  Building2,
  ChevronRight,
  Download,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { Agency } from "@/lib/platform/platform-admin";
import { AgencyDrawer } from "./AgencyDrawer";
import { useAdmin } from "./context";
import { NewAgencyModal } from "./NewAgencyModal";
import { NewDemoModal } from "./NewDemoModal";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Segmented,
  Skeleton,
  inputCls,
} from "./ui";

type Filter = "all" | "active" | "demo" | "suspended" | "deleted";
type Sort = "name" | "newest" | "properties";

const STATE = {
  active: ["green", "Aktywne"],
  suspended: ["amber", "Zawieszone"],
  deleted: ["stone", "Usunięte"],
} as const;

function exportCsv(rows: Agency[]) {
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [
    [
      "Nazwa",
      "Schemat",
      "Domena główna",
      "E-mail",
      "Telefon",
      "NIP",
      "Status",
      "Utworzone",
      "Użytkownicy",
      "Oferty",
    ].join(";"),
    ...rows.map((a) =>
      [
        a.name,
        a.schema_name,
        a.primary_domain,
        a.email,
        a.phone,
        a.nip,
        STATE[a.state][1],
        a.created_on,
        a.stats.users,
        a.stats.properties,
      ]
        .map(esc)
        .join(";"),
    ),
  ];
  const url = URL.createObjectURL(
    new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "biura.csv";
  a.click();
  URL.revokeObjectURL(url);
}

export function AgenciesPage() {
  const { agencies } = useAdmin();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("name");
  const [selected, setSelected] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [creatingDemo, setCreatingDemo] = useState(false);

  const counts = useMemo(() => {
    const list = agencies ?? [];
    return {
      all: list.filter((a) => a.state !== "deleted").length,
      active: list.filter((a) => a.state === "active" && !a.is_demo).length,
      demo: list.filter((a) => a.is_demo && a.state !== "deleted").length,
      suspended: list.filter((a) => a.state === "suspended").length,
      deleted: list.filter((a) => a.state === "deleted").length,
    };
  }, [agencies]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (agencies ?? [])
      .filter((a) =>
        filter === "all"
          ? a.state !== "deleted"
          : filter === "demo"
            ? a.is_demo && a.state !== "deleted"
            : filter === "active"
              ? a.state === "active" && !a.is_demo
              : a.state === filter,
      )
      .filter(
        (a) =>
          !q ||
          [
            a.name,
            a.schema_name,
            a.email,
            ...a.domains.map((d) => d.domain),
          ].some((v) => v.toLowerCase().includes(q)),
      )
      .sort((a, b) =>
        sort === "name"
          ? a.name.localeCompare(b.name, "pl")
          : sort === "newest"
            ? (b.created_on ?? "").localeCompare(a.created_on ?? "")
            : (b.stats.properties ?? 0) - (a.stats.properties ?? 0),
      );
  }, [agencies, query, filter, sort]);

  const current = agencies?.find((a) => a.id === selected) ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            className={`${inputCls} pl-9`}
            placeholder="Szukaj po nazwie, domenie, e-mailu…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Szukaj biur"
          />
        </div>
        <select
          className={`${inputCls} !w-auto`}
          value={sort}
          onChange={(e) => setSort(e.target.value as Sort)}
          aria-label="Sortowanie"
        >
          <option value="name">Nazwa A-Z</option>
          <option value="newest">Najnowsze</option>
          <option value="properties">Najwięcej ofert</option>
        </select>
        <Button onClick={() => exportCsv(shown)} disabled={shown.length === 0}>
          <Download className="h-4 w-4" /> CSV
        </Button>
        <Button onClick={() => setCreatingDemo(true)}>
          <Sparkles className="h-4 w-4" /> Nowe demo
        </Button>
        <Button variant="primary" onClick={() => setCreating(true)}>
          <Plus className="h-4 w-4" /> Nowe biuro
        </Button>
      </div>

      <Segmented
        value={filter}
        onChange={setFilter}
        className="max-w-full overflow-x-auto"
        options={[
          { value: "all", label: `Wszystkie (${counts.all})` },
          { value: "active", label: `Aktywne (${counts.active})` },
          { value: "demo", label: `Demo (${counts.demo})` },
          { value: "suspended", label: `Zawieszone (${counts.suspended})` },
          { value: "deleted", label: `Usunięte (${counts.deleted})` },
        ]}
      />

      <Card className="!p-0 overflow-hidden">
        {agencies === null ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : shown.length === 0 ? (
          <EmptyState
            icon={<Building2 className="h-5 w-5" />}
            title={agencies.length === 0 ? "Brak biur" : "Nic nie znaleziono"}
            text={
              agencies.length === 0
                ? "Utwórz pierwsze biuro przyciskiem „Nowe biuro”."
                : "Zmień frazę wyszukiwania lub filtr."
            }
          />
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase tracking-wide text-stone-500 dark:border-white/10 dark:bg-white/5">
              <tr>
                <th className="px-4 py-3 font-medium">Biuro</th>
                <th className="hidden px-4 py-3 font-medium md:table-cell">
                  Domena główna
                </th>
                <th className="hidden px-4 py-3 text-right font-medium sm:table-cell">
                  Użytk.
                </th>
                <th className="hidden px-4 py-3 text-right font-medium sm:table-cell">
                  Oferty
                </th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-white/5">
              {shown.map((a) => (
                <tr
                  key={a.id}
                  tabIndex={0}
                  onClick={() => setSelected(a.id)}
                  onKeyDown={(e) => e.key === "Enter" && setSelected(a.id)}
                  className="cursor-pointer transition hover:bg-stone-50 focus-visible:bg-stone-50 focus-visible:outline-none dark:hover:bg-white/5 dark:focus-visible:bg-white/5"
                >
                  <td className="px-4 py-3">
                    <p className="flex items-center gap-2 font-medium">
                      {a.name}
                      {a.is_demo ? <Badge tone="indigo">DEMO</Badge> : null}
                    </p>
                    <p className="truncate text-xs text-stone-500">
                      {a.email || a.schema_name}
                    </p>
                  </td>
                  <td className="hidden px-4 py-3 md:table-cell">
                    <span className="font-mono text-xs">
                      {a.primary_domain ?? "-"}
                    </span>
                    {a.domains.length > 1 ? (
                      <span className="ml-1.5 text-xs text-stone-500">
                        +{a.domains.length - 1}
                      </span>
                    ) : null}
                  </td>
                  <td className="hidden px-4 py-3 text-right tabular-nums sm:table-cell">
                    {a.stats.users ?? "-"}
                  </td>
                  <td className="hidden px-4 py-3 text-right tabular-nums sm:table-cell">
                    {a.stats.properties ?? "-"}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={STATE[a.state][0]}>{STATE[a.state][1]}</Badge>
                  </td>
                  <td className="pr-3 text-stone-400">
                    <ChevronRight className="h-4 w-4" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <AgencyDrawer agency={current} onClose={() => setSelected(null)} />
      <NewAgencyModal open={creating} onClose={() => setCreating(false)} />
      <NewDemoModal
        open={creatingDemo}
        onClose={() => setCreatingDemo(false)}
      />
    </div>
  );
}
