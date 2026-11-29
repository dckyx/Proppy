/**
 * Poszczególne widżety pulpitu CRM.
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import CountUp from "@/components/vendor/react-bits/CountUp";
import {
  Building2,
  Calendar,
  ClipboardList,
  Users,
  type LucideIcon,
} from "@/components/crm/icons";
import { listAppointments, type CrmAppointment } from "@/lib/crm/appointments";
import { listMatches } from "@/lib/crm/clients";
import { listLeads, type CrmLead } from "@/lib/crm/leads";
import { listProperties } from "@/lib/crm/properties";
import { listTasks, type CrmTask } from "@/lib/crm/tasks";
import { formatDateTime, LEAD_STATUS_LABELS } from "@/lib/crm/pipeline-labels";
import { STATUS_LABELS } from "@/lib/crm/property-labels";
import type { LeadStatus, PropertyStatus } from "@/types";
import {
  endOfToday,
  endOfWeek,
  startOfToday,
  WidgetEmpty,
  WidgetShell,
} from "./widgetShared";

type WidgetProps = {
  editing?: boolean;
  onRemove?: () => void;
};

export function StatsKpisWidget({ editing, onRemove }: WidgetProps) {
  const [activeProps, setActiveProps] = useState(0);
  const [leadCount, setLeadCount] = useState(0);
  const [appointments, setAppointments] = useState(0);
  const [matchCount, setMatchCount] = useState(0);

  useEffect(() => {
    const from = startOfToday().toISOString();
    const to = endOfToday().toISOString();
    void listProperties({ status: "active" })
      .then((r) => setActiveProps(r.count ?? r.results.length))
      .catch(() => setActiveProps(0));
    void listLeads({ status: "new" })
      .then((r) => setLeadCount(r.count ?? r.results.length))
      .catch(() => setLeadCount(0));
    void listAppointments({ from, to })
      .then((r) => setAppointments(r.results.length))
      .catch(() => setAppointments(0));
    void listMatches({})
      .then((r) => setMatchCount(r.count ?? r.results.length))
      .catch(() => setMatchCount(0));
  }, []);

  const counts = [
    {
      label: "Aktywne oferty",
      value: activeProps,
      hint: "w sprzedaży / wynajmie",
      href: "/crm/properties",
    },
    {
      label: "Nowe leady",
      value: leadCount,
      hint: "do obsługi",
      href: "/crm/leads",
    },
    {
      label: "Spotkania dziś",
      value: appointments,
      hint: "w kalendarzu",
      href: "/crm/calendar",
    },
    {
      label: "Dopasowania",
      value: matchCount,
      hint: "do sprawdzenia",
      href: "/crm/matches",
    },
  ];

  return (
    <WidgetShell
      title="Wskaźniki"
      subtitle="Stan biura"
      editing={editing}
      onRemove={onRemove}
    >
      <div className="grid h-full gap-2 p-3 sm:grid-cols-2 lg:grid-cols-4 sm:p-4">
        {counts.map((stat) => (
          <Link
            key={stat.label}
            href={stat.href}
            className="rounded-agency border border-primary/10 bg-muted/50 px-3 py-3 hover:border-primary/20"
          >
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-2xl font-semibold tabular-nums text-primary">
                <CountUp to={stat.value} duration={1.1} />
              </p>
              <p className="text-[10px] text-foreground/45">{stat.hint}</p>
            </div>
            <p className="mt-1 text-xs font-medium text-foreground/70">
              {stat.label}
            </p>
          </Link>
        ))}
      </div>
    </WidgetShell>
  );
}

export function AppointmentsTodayWidget({ editing, onRemove }: WidgetProps) {
  const [rows, setRows] = useState<CrmAppointment[]>([]);

  useEffect(() => {
    void listAppointments({
      from: startOfToday().toISOString(),
      to: endOfToday().toISOString(),
    })
      .then((r) => setRows(r.results))
      .catch(() => setRows([]));
  }, []);

  return (
    <WidgetShell
      title="Spotkania dziś"
      subtitle="Harmonogram dnia"
      href="/crm/calendar"
      linkLabel="Kalendarz"
      editing={editing}
      onRemove={onRemove}
    >
      {rows.length === 0 ? (
        <WidgetEmpty
          title="Brak spotkań"
          description="Na dziś nie ma zaplanowanych wizyt."
          icon={Calendar}
        />
      ) : (
        <ul className="divide-y divide-primary/8 px-2 py-2 sm:px-3">
          {rows.map((item) => (
            <li key={item.id}>
              <Link
                href="/crm/calendar"
                className="group flex gap-3 rounded-agency px-3 py-3 transition-colors hover:bg-primary/[0.04]"
              >
                <span className="mt-0.5 w-12 shrink-0 font-heading text-sm font-semibold tabular-nums text-primary">
                  {new Date(item.start_time).toLocaleTimeString("pl-PL", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-foreground group-hover:text-primary">
                    {item.client_name || "Spotkanie"}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-foreground/50">
                    {[item.property_title, item.meeting_type]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </WidgetShell>
  );
}

export function OpenTasksWidget({ editing, onRemove }: WidgetProps) {
  const [rows, setRows] = useState<CrmTask[]>([]);

  useEffect(() => {
    void listTasks({ completed: "0" })
      .then((r) => setRows(r.results.slice(0, 8)))
      .catch(() => setRows([]));
  }, []);

  return (
    <WidgetShell
      title="Zadania otwarte"
      subtitle="Do domknięcia"
      href="/crm/tasks"
      linkLabel="Wszystkie"
      editing={editing}
      onRemove={onRemove}
    >
      {rows.length === 0 ? (
        <WidgetEmpty
          title="Brak zadań"
          description="Wszystko na dziś domknięte."
          icon={ClipboardList}
        />
      ) : (
        <ul className="flex flex-col gap-1 p-2 sm:p-3">
          {rows.map((item) => (
            <li key={item.id}>
              <Link
                href="/crm/tasks"
                className="block rounded-agency px-3 py-2.5 transition-colors hover:bg-primary/[0.04]"
              >
                <span className="block text-sm font-medium text-foreground">
                  {item.title}
                </span>
                <span className="mt-0.5 block text-xs text-foreground/50">
                  {item.due_date
                    ? `Termin: ${formatDateTime(item.due_date)}`
                    : item.client_name || item.property_title || "Bez terminu"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </WidgetShell>
  );
}

export function NewLeadsWidget({ editing, onRemove }: WidgetProps) {
  const [rows, setRows] = useState<CrmLead[]>([]);

  useEffect(() => {
    void listLeads({ status: "new" })
      .then((r) => setRows(r.results.slice(0, 6)))
      .catch(() => setRows([]));
  }, []);

  return (
    <WidgetShell
      title="Nowe leady"
      subtitle="Zgłoszenia ze strony"
      href="/crm/leads"
      linkLabel="Lista"
      editing={editing}
      onRemove={onRemove}
    >
      {rows.length === 0 ? (
        <WidgetEmpty title="Brak nowych leadów" icon={Users} />
      ) : (
        <ul className="divide-y divide-primary/8 p-2 sm:p-3">
          {rows.map((item) => (
            <li key={item.id}>
              <Link
                href="/crm/leads"
                className="block rounded-agency px-3 py-2.5 transition-colors hover:bg-primary/[0.04]"
              >
                <span className="inline-block rounded-md bg-primary/8 px-2 py-0.5 text-[11px] font-medium text-primary">
                  {LEAD_STATUS_LABELS[item.status as LeadStatus] ?? item.status}
                </span>
                <span className="mt-1.5 block text-sm font-medium text-foreground">
                  {item.name}
                </span>
                <span className="mt-0.5 block text-xs text-foreground/50">
                  {item.property_title || `Oferta #${item.property}`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </WidgetShell>
  );
}

export function MatchesSummaryWidget({ editing, onRemove }: WidgetProps) {
  const [matchCount, setMatchCount] = useState(0);

  useEffect(() => {
    void listMatches({})
      .then((r) => setMatchCount(r.count ?? r.results.length))
      .catch(() => setMatchCount(0));
  }, []);

  return (
    <WidgetShell
      title="Dopasowania"
      subtitle="Klient ↔ oferta"
      href="/crm/matches"
      linkLabel="Skrzynka"
      editing={editing}
      onRemove={onRemove}
    >
      <div className="flex h-full flex-col justify-center gap-2 p-5">
        <p className="text-3xl font-semibold tabular-nums text-primary">
          <CountUp to={matchCount} duration={1.1} />
        </p>
        <p className="text-sm text-foreground/60">
          {matchCount > 0
            ? "dopasowań w skrzynce"
            : "Brak dopasowań. Uruchom dopasowanie w profilu klienta."}
        </p>
        <Link
          href="/crm/matches"
          className="text-sm font-medium text-primary hover:underline"
        >
          Otwórz dopasowania
        </Link>
      </div>
    </WidgetShell>
  );
}

export function QuickActionsWidget({ editing, onRemove }: WidgetProps) {
  const actions: { href: string; label: string; icon: LucideIcon }[] = [
    { href: "/crm/properties/new", label: "Nowa oferta", icon: Building2 },
    { href: "/crm/calendar", label: "Kalendarz", icon: Calendar },
    { href: "/crm/leads", label: "Leady", icon: Users },
    { href: "/crm/tasks", label: "Zadania", icon: ClipboardList },
    { href: "/crm/clients", label: "Klienci", icon: Users },
    { href: "/crm/matches", label: "Matching", icon: ClipboardList },
  ];

  return (
    <WidgetShell
      title="Szybkie akcje"
      subtitle="Skróty do najczęstszych operacji"
      editing={editing}
      onRemove={onRemove}
    >
      <div className="grid grid-cols-2 gap-2 p-3 sm:p-4">
        {actions.map((a) => {
          const Icon = a.icon;
          return (
            <Link
              key={a.href + a.label}
              href={a.href}
              className="inline-flex items-center gap-2 rounded-agency border border-primary/10 px-3 py-2.5 text-sm font-medium text-primary transition hover:bg-primary/5"
            >
              <Icon size={15} strokeWidth={1.75} aria-hidden />
              {a.label}
            </Link>
          );
        })}
      </div>
    </WidgetShell>
  );
}

const STATUS_ORDER: PropertyStatus[] = [
  "draft",
  "active",
  "reserved",
  "sold",
  "rented",
  "archived",
];

export function PropertiesStatusWidget({ editing, onRemove }: WidgetProps) {
  const [counts, setCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    void listProperties({ archived: "include" })
      .then((r) => {
        const map: Record<string, number> = {};
        for (const row of r.results) {
          const s = row.status || "unknown";
          map[s] = (map[s] || 0) + 1;
        }
        setCounts(map);
      })
      .catch(() => setCounts({}));
  }, []);

  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const rows = STATUS_ORDER.filter((s) => counts[s]).map((s) => ({
    status: s,
    count: counts[s] || 0,
  }));

  return (
    <WidgetShell
      title="Oferty wg statusu"
      subtitle={total ? `${total} łącznie` : "Rozkład statusów"}
      href="/crm/properties"
      linkLabel="Lista"
      editing={editing}
      onRemove={onRemove}
    >
      {rows.length === 0 ? (
        <WidgetEmpty title="Brak ofert" icon={Building2} />
      ) : (
        <ul className="space-y-2.5 p-4">
          {rows.map((row) => {
            const pct = total ? Math.round((row.count / total) * 100) : 0;
            return (
              <li key={row.status}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground/70">
                    {STATUS_LABELS[row.status] ?? row.status}
                  </span>
                  <span className="tabular-nums text-foreground/45">
                    {row.count} · {pct}%
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-primary/10">
                  <div
                    className="h-full rounded-full bg-primary/70 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </WidgetShell>
  );
}

export function WeekAppointmentsWidget({ editing, onRemove }: WidgetProps) {
  const [rows, setRows] = useState<CrmAppointment[]>([]);

  useEffect(() => {
    void listAppointments({
      from: startOfToday().toISOString(),
      to: endOfWeek().toISOString(),
    })
      .then((r) => setRows(r.results.slice(0, 10)))
      .catch(() => setRows([]));
  }, []);

  return (
    <WidgetShell
      title="Tydzień naprzód"
      subtitle="Spotkania na najbliższe 7 dni"
      href="/crm/calendar"
      linkLabel="Kalendarz"
      editing={editing}
      onRemove={onRemove}
    >
      {rows.length === 0 ? (
        <WidgetEmpty title="Brak spotkań w tym tygodniu" icon={Calendar} />
      ) : (
        <ul className="divide-y divide-primary/8 px-2 py-2 sm:px-3">
          {rows.map((item) => {
            const start = new Date(item.start_time);
            return (
              <li key={item.id}>
                <Link
                  href="/crm/calendar"
                  className="flex flex-wrap items-center gap-3 rounded-agency px-3 py-3 transition-colors hover:bg-primary/[0.04] sm:flex-nowrap"
                >
                  <span className="w-28 shrink-0 text-xs font-medium text-primary">
                    {start.toLocaleDateString("pl-PL", {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                    })}{" "}
                    {start.toLocaleTimeString("pl-PL", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">
                      {item.client_name || "Spotkanie"}
                    </span>
                    <span className="block truncate text-xs text-foreground/50">
                      {[item.property_title, item.meeting_type]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </WidgetShell>
  );
}
