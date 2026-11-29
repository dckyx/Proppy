/**
 * Pomocnicze elementy sekcji pulpitu: daty, opcje i drobne komponenty.
 */
"use client";

import { type RankingMetric, type RankingPeriod } from "@/lib/crm/dashboard";

export const WEEKDAYS = [
  "Pon",
  "Wt",
  "Śr",
  "Czw",
  "Pt",
  "Sob",
  "Niedz",
] as const;

export const METRIC_OPTIONS: {
  id: RankingMetric;
  label: string;
  unit: string;
}[] = [
  { id: "sold", label: "Sprzedane", unit: "nieruchomości" },
  { id: "clients", label: "Klienci", unit: "obsłużeni" },
  { id: "listings", label: "Oferty", unit: "pozyskane" },
];

export const PERIOD_OPTIONS: { id: RankingPeriod; label: string }[] = [
  { id: "week", label: "Tydzień" },
  { id: "month", label: "Miesiąc" },
];

export function mondayOf(d = new Date()) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

export function addDays(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function isoDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

export function timeToMinutes(t: string) {
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function AgentAvatar({
  name,
  photo,
  size = 32,
}: {
  name: string;
  photo: string | null;
  size?: number;
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

  if (photo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photo}
        alt=""
        width={size}
        height={size}
        className="rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <span
      className="inline-flex items-center justify-center rounded-full bg-muted text-xs font-medium text-primary"
      style={{ width: size, height: size }}
      aria-hidden
    >
      {initials || "?"}
    </span>
  );
}

export function SectionHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="font-heading text-lg font-semibold text-foreground">
          {title}
        </h2>
        {description ? (
          <p className="mt-0.5 text-sm text-foreground/55">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}
