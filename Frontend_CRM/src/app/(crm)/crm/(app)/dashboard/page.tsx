/**
 * Pulpit CRM.
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useCurrentUser } from "@/components/crm/auth/AuthProvider";
import { DashboardBoard } from "@/components/crm/dashboard/DashboardBoard";
import { DashboardInsights } from "@/components/crm/dashboard/DashboardInsights";
import { Building2, Calendar } from "@/components/crm/icons";

/** Dzień dobry do 17:59, od 18:00 (i w nocy) dobry wieczór. */
function greeting(now: Date) {
  const h = now.getHours();
  return h >= 5 && h < 18 ? "Dzień dobry" : "Dobry wieczór";
}

/** Data i zegar na żywo. Render dopiero po zamontowaniu, żeby uniknąć różnic SSR/klient. */
function useNow() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

export default function CrmDashboardPage() {
  const { user, displayName } = useCurrentUser();
  const firstName = user?.first_name || displayName.split(" ")[1] || "Agencie";
  const now = useNow();

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p
            className="flex min-h-5 items-center gap-2 text-sm text-foreground/50"
            aria-live="off"
          >
            {now ? (
              <>
                <span className="capitalize">
                  {new Intl.DateTimeFormat("pl-PL", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  }).format(now)}
                </span>
                <span aria-hidden>·</span>
                <span className="font-medium tabular-nums text-foreground/70">
                  {new Intl.DateTimeFormat("pl-PL", {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  }).format(now)}
                </span>
              </>
            ) : null}
          </p>
          <h1 className="mt-1 font-heading text-2xl font-semibold text-foreground sm:text-3xl">
            {now ? greeting(now) : "Witaj"}, {firstName}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/crm/properties/new"
            className="inline-flex items-center gap-2 rounded-agency bg-primary px-3.5 py-2 text-sm font-medium text-background hover:opacity-90"
          >
            <Building2 size={16} strokeWidth={1.75} aria-hidden />
            Dodaj ofertę
          </Link>
          <Link
            href="/crm/calendar"
            className="inline-flex items-center gap-2 rounded-agency border border-primary/15 bg-background px-3.5 py-2 text-sm font-medium text-primary hover:bg-primary/5"
          >
            <Calendar size={16} strokeWidth={1.75} aria-hidden />
            Kalendarz
          </Link>
        </div>
      </header>

      <section aria-labelledby="dashboard-widgets-heading">
        <h2
          id="dashboard-widgets-heading"
          className="mb-3 font-heading text-lg font-semibold text-foreground"
        >
          Widżety
        </h2>
        <DashboardBoard />
      </section>

      <DashboardInsights />
    </div>
  );
}
