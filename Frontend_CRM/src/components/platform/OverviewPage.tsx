/** Przegląd: kluczowe liczby, nowe biura w czasie, rzeczy wymagające uwagi i ostatnie zdarzenia. */
"use client";

import {
  AlertTriangle,
  Building2,
  Globe,
  Home,
  PauseCircle,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { call, type AuditEntry } from "@/lib/platform/platform-admin";
import { auditInfo } from "./audit-labels";
import { useAdmin } from "./context";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Skeleton,
  timeAgo,
  useNow,
} from "./ui";

function Stat({
  icon,
  label,
  value,
  tone,
}: {
  icon: ReactNode;
  label: string;
  value: number | string | undefined;
  tone: string;
}) {
  return (
    <Card className="!p-4">
      <div className="flex items-center gap-3">
        <span
          className={`flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}
        >
          {icon}
        </span>
        <div>
          <p className="text-2xl font-semibold tabular-nums leading-none">
            {value ?? <Skeleton className="h-7 w-10" />}
          </p>
          <p className="mt-1 text-xs text-stone-500">{label}</p>
        </div>
      </div>
    </Card>
  );
}

const MONTHS = [
  "sty",
  "lut",
  "mar",
  "kwi",
  "maj",
  "cze",
  "lip",
  "sie",
  "wrz",
  "paź",
  "lis",
  "gru",
];

export function OverviewPage({
  onNavigate,
}: {
  onNavigate: (page: "agencies" | "audit" | "inquiries") => void;
}) {
  const { agencies, inquiryCount } = useAdmin();
  const now = useNow();
  const [events, setEvents] = useState<AuditEntry[] | null>(null);
  useEffect(() => {
    call<AuditEntry[]>("GET", "audit?limit=6")
      .then(setEvents)
      .catch(() => setEvents([]));
  }, []);

  const stats = useMemo(() => {
    const live = (agencies ?? []).filter((a) => a.state !== "deleted");
    return {
      active: live.filter((a) => a.state === "active").length,
      suspended: live.filter((a) => a.state === "suspended").length,
      domains: live.reduce((n, a) => n + a.domains.length, 0),
      users: live.reduce((n, a) => n + (a.stats.users ?? 0), 0),
      properties: live.reduce((n, a) => n + (a.stats.properties ?? 0), 0),
    };
  }, [agencies]);

  // Nowe biura w ostatnich 6 miesiącach.
  const chart = useMemo(() => {
    const base = new Date(now);
    const buckets = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(base.getFullYear(), base.getMonth() - (5 - i), 1);
      return {
        key: `${d.getFullYear()}-${d.getMonth()}`,
        label: MONTHS[d.getMonth()],
        count: 0,
      };
    });
    for (const a of agencies ?? []) {
      if (!a.created_on) continue;
      const d = new Date(a.created_on);
      const b = buckets.find(
        (x) => x.key === `${d.getFullYear()}-${d.getMonth()}`,
      );
      if (b) b.count += 1;
    }
    return buckets;
  }, [agencies, now]);
  const max = Math.max(1, ...chart.map((b) => b.count));

  const attention = (agencies ?? []).filter((a) => a.state === "suspended");
  const biggest = [...(agencies ?? [])]
    .filter((a) => a.state !== "deleted")
    .sort((a, b) => (b.stats.properties ?? 0) - (a.stats.properties ?? 0))
    .slice(0, 5);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat
          icon={<Building2 className="h-5 w-5" />}
          label="Aktywne biura"
          value={agencies ? stats.active : undefined}
          tone="bg-indigo-500/10 text-indigo-600 dark:text-indigo-300"
        />
        <Stat
          icon={<PauseCircle className="h-5 w-5" />}
          label="Zawieszone"
          value={agencies ? stats.suspended : undefined}
          tone="bg-amber-500/10 text-amber-600 dark:text-amber-300"
        />
        <Stat
          icon={<Globe className="h-5 w-5" />}
          label="Domeny"
          value={agencies ? stats.domains : undefined}
          tone="bg-sky-500/10 text-sky-600 dark:text-sky-300"
        />
        <Stat
          icon={<Users className="h-5 w-5" />}
          label="Użytkownicy"
          value={agencies ? stats.users : undefined}
          tone="bg-emerald-500/10 text-emerald-600 dark:text-emerald-300"
        />
        <Stat
          icon={<Home className="h-5 w-5" />}
          label="Oferty"
          value={agencies ? stats.properties : undefined}
          tone="bg-violet-500/10 text-violet-600 dark:text-violet-300"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card
          title="Nowe biura (ostatnie 6 miesięcy)"
          className="lg:col-span-2"
        >
          <div className="flex h-44 gap-3">
            {chart.map((b) => (
              <div
                key={b.key}
                className="flex flex-1 flex-col items-center gap-2"
              >
                <div className="flex w-full flex-1 flex-col items-center justify-end gap-1">
                  <span className="text-xs font-medium tabular-nums text-stone-500">
                    {b.count || ""}
                  </span>
                  <div
                    className="w-full rounded-t-lg bg-gradient-to-t from-indigo-600 to-violet-400 transition-all"
                    style={{
                      height: `${b.count ? Math.max(8, (b.count / max) * 80) : 3}%`,
                      opacity: b.count ? 1 : 0.25,
                    }}
                  />
                </div>
                <span className="text-xs text-stone-500">{b.label}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Wymaga uwagi">
          {attention.length === 0 && inquiryCount === 0 ? (
            <EmptyState
              icon={<AlertTriangle className="h-5 w-5" />}
              title="Wszystko w porządku"
              text="Brak zawieszonych biur i nowych zapytań."
            />
          ) : (
            <ul className="space-y-2 text-sm">
              {inquiryCount > 0 ? (
                <li className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate("inquiries")}
                    className="text-left hover:underline"
                  >
                    Nowe zapytania o biuro: {inquiryCount}
                  </button>
                  <Badge tone="indigo">do obsługi</Badge>
                </li>
              ) : null}
              {attention.map((a) => (
                <li
                  key={a.id}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="truncate">{a.name}</span>
                  <Badge tone="amber">zawieszone</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Największe biura (oferty)">
          <ul className="space-y-3">
            {biggest.map((a) => (
              <li key={a.id} className="space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <span className="truncate">{a.name}</span>
                  <span className="tabular-nums text-stone-500">
                    {a.stats.properties ?? "-"}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-stone-200 dark:bg-white/10">
                  <div
                    className="h-full rounded-full bg-indigo-500"
                    style={{
                      width: `${((a.stats.properties ?? 0) / Math.max(1, biggest[0]?.stats.properties ?? 1)) * 100}%`,
                    }}
                  />
                </div>
              </li>
            ))}
            {agencies && biggest.length === 0 ? (
              <p className="text-sm text-stone-500">Brak biur.</p>
            ) : null}
          </ul>
        </Card>

        <Card
          title="Ostatnie zdarzenia"
          className="lg:col-span-2"
          action={
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onNavigate("audit")}
            >
              Zobacz wszystkie
            </Button>
          }
        >
          {events === null ? (
            <Skeleton className="h-28 w-full" />
          ) : (
            <ul className="divide-y divide-stone-100 dark:divide-white/5">
              {events.map((e) => {
                const info = auditInfo(e.action);
                return (
                  <li
                    key={e.id}
                    className="flex items-center justify-between gap-3 py-2.5 text-sm"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Badge tone={info.tone}>{info.label}</Badge>
                      <span className="truncate text-stone-500">
                        {e.target}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs text-stone-500">
                      {timeAgo(e.created_at, now)}
                    </span>
                  </li>
                );
              })}
              {events.length === 0 ? (
                <li className="py-2 text-sm text-stone-500">Brak zdarzeń.</li>
              ) : null}
            </ul>
          )}
        </Card>
      </div>
      <div className="flex justify-end">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onNavigate("agencies")}
        >
          Przejdź do biur
        </Button>
      </div>
    </div>
  );
}
