/**
 * Sekcje pulpitu pod widżetami: ranking, popularne oferty, grafik.
 */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useCurrentUser } from "@/components/crm/auth/AuthProvider";
import { HotOfferBadge, hotOfferFrameClass } from "@/components/HotOfferMark";
import { Building2, ChevronLeft, ChevronRight } from "@/components/crm/icons";
import {
  getDashboardHotOffers,
  getDashboardRanking,
  getDashboardSchedule,
  type HotOffer,
  type RankingMetric,
  type RankingPeriod,
  type RankingRow,
  type ScheduleAgent,
  type ScheduleResponse,
} from "@/lib/crm/dashboard";
import { formatPrice } from "@/lib/crm/property-labels";
import { isAdmin } from "@/lib/auth/types";
import { Photo } from "@/components/ui/Photo";
import {
  PanelEmpty,
  PanelError,
  PanelLoading,
  SegmentedControl,
} from "./asyncState";

const WEEKDAYS = ["Pon", "Wt", "Śr", "Czw", "Pt", "Sob", "Niedz"] as const;

const METRIC_OPTIONS: { id: RankingMetric; label: string; unit: string }[] = [
  { id: "sold", label: "Sprzedane", unit: "nieruchomości" },
  { id: "clients", label: "Klienci", unit: "obsłużeni" },
  { id: "listings", label: "Oferty", unit: "pozyskane" },
];

const PERIOD_OPTIONS: { id: RankingPeriod; label: string }[] = [
  { id: "week", label: "Tydzień" },
  { id: "month", label: "Miesiąc" },
];

function mondayOf(d = new Date()) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

function addDays(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

function isoDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

function timeToMinutes(t: string) {
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function AgentAvatar({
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

function SectionHeader({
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

function RankingSection() {
  const [period, setPeriod] = useState<RankingPeriod>("week");
  const [metric, setMetric] = useState<RankingMetric>("sold");
  const [rows, setRows] = useState<RankingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const metricMeta =
    METRIC_OPTIONS.find((m) => m.id === metric) ?? METRIC_OPTIONS[0]!;

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    void getDashboardRanking(period, metric)
      .then((r) => {
        if (!cancelled) setRows(r.ranking);
      })
      .catch((e) => {
        if (!cancelled) {
          setRows([]);
          setError(
            e instanceof Error ? e.message : "Nie udało się pobrać rankingu.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [period, metric, reloadKey]);

  return (
    <section className="rounded-agency border border-primary/10 bg-background p-4 sm:p-5">
      <SectionHeader
        title="Ranking agentów"
        description={`Według: ${metricMeta.label.toLowerCase()} · okres: ${period === "week" ? "7 dni" : "30 dni"}`}
        actions={
          <>
            <SegmentedControl
              ariaLabel="Metryka rankingu"
              value={metric}
              options={METRIC_OPTIONS}
              onChange={setMetric}
            />
            <SegmentedControl
              ariaLabel="Okres rankingu"
              value={period}
              options={PERIOD_OPTIONS}
              onChange={setPeriod}
            />
          </>
        }
      />

      {loading ? (
        <PanelLoading label="Ładowanie rankingu…" />
      ) : error ? (
        <PanelError
          message={error}
          onRetry={() => setReloadKey((k) => k + 1)}
        />
      ) : rows.length === 0 ? (
        <PanelEmpty>Brak danych w wybranym okresie.</PanelEmpty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[28rem] border-collapse text-sm">
            <thead>
              <tr className="border-b border-primary/10 text-left text-xs text-foreground/50">
                <th className="px-2 py-2 font-medium">#</th>
                <th className="px-2 py-2 font-medium">Agent</th>
                <th className="px-2 py-2 font-medium text-right">
                  {metricMeta.label}
                </th>
                <th className="hidden px-2 py-2 font-medium text-right sm:table-cell">
                  Sprzedane
                </th>
                <th className="hidden px-2 py-2 font-medium text-right sm:table-cell">
                  Klienci
                </th>
                <th className="hidden px-2 py-2 font-medium text-right md:table-cell">
                  Oferty
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.agent_id}
                  className="border-b border-primary/8 last:border-0"
                >
                  <td className="px-2 py-2.5 tabular-nums text-foreground/50">
                    {row.rank}
                  </td>
                  <td className="px-2 py-2.5">
                    <span className="inline-flex items-center gap-2">
                      <AgentAvatar name={row.name} photo={row.photo_url} />
                      <span className="font-medium text-primary">
                        {row.name}
                      </span>
                    </span>
                  </td>
                  <td className="px-2 py-2.5 text-right font-semibold tabular-nums text-primary">
                    {row.value}
                  </td>
                  <td className="hidden px-2 py-2.5 text-right tabular-nums text-foreground/60 sm:table-cell">
                    {row.stats.sold}
                  </td>
                  <td className="hidden px-2 py-2.5 text-right tabular-nums text-foreground/60 sm:table-cell">
                    {row.stats.clients}
                  </td>
                  <td className="hidden px-2 py-2.5 text-right tabular-nums text-foreground/60 md:table-cell">
                    {row.stats.listings}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function HotOffersSection({ admin }: { admin: boolean }) {
  const [offers, setOffers] = useState<HotOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    void getDashboardHotOffers()
      .then((r) => setOffers(r.offers))
      .catch((e) => {
        setOffers([]);
        setError(
          e instanceof Error ? e.message : "Nie udało się pobrać ofert.",
        );
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <section className="rounded-agency border border-primary/10 bg-background p-4 sm:p-5">
      <SectionHeader
        title={admin ? "Popularne oferty" : "Twoje popularne oferty"}
        description="Aktywne oferty z największą liczbą prezentacji, leadów i spotkań."
        actions={
          <Link
            href="/crm/properties"
            className="text-sm font-medium text-primary hover:underline"
          >
            Wszystkie oferty
          </Link>
        }
      />

      {loading ? (
        <PanelLoading label="Ładowanie ofert…" />
      ) : error ? (
        <PanelError message={error} onRetry={load} />
      ) : offers.length === 0 ? (
        <PanelEmpty>
          Brak ofert z aktywnością. Pojawią się tu po pierwszych zgłoszeniach,
          prezentacjach lub spotkaniach.
        </PanelEmpty>
      ) : (
        <ul className="divide-y divide-primary/8">
          {offers.map((offer) => (
            <li key={offer.id}>
              <Link
                href={`/crm/properties/${offer.id}`}
                className={[
                  "flex gap-3 rounded-agency border border-transparent py-3 pl-1 pr-2 transition-colors hover:bg-primary/[0.03] sm:gap-4",
                  hotOfferFrameClass(true),
                ].join(" ")}
              >
                <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-md bg-muted sm:h-20 sm:w-28">
                  {offer.image_url ? (
                    <Photo
                      src={offer.image_url}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="flex h-full items-center justify-center text-foreground/25">
                      <Building2 size={20} strokeWidth={1.5} aria-hidden />
                    </span>
                  )}
                  <HotOfferBadge className="absolute left-1 top-1" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-primary">
                    {offer.title}
                  </p>
                  <p className="mt-0.5 text-sm text-foreground/70">
                    {formatPrice(offer.price, offer.currency)}
                    {offer.city ? ` · ${offer.city}` : ""}
                  </p>
                  <p className="mt-1 text-xs text-foreground/45">
                    {[
                      offer.metrics.viewings
                        ? `${offer.metrics.viewings} prezentacji`
                        : null,
                      offer.metrics.leads
                        ? `${offer.metrics.leads} leadów`
                        : null,
                      offer.metrics.appointments
                        ? `${offer.metrics.appointments} spotkań`
                        : null,
                      offer.agent_name && admin
                        ? `agent: ${offer.agent_name}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ScheduleSection({ admin }: { admin: boolean }) {
  const [weekStart, setWeekStart] = useState(() => mondayOf());
  const [data, setData] = useState<ScheduleResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeAgent, setActiveAgent] = useState<number | null>(null);

  const from = isoDate(weekStart);
  const to = isoDate(addDays(weekStart, 6));

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    void getDashboardSchedule({ from, to })
      .then((r) => {
        setData(r);
        setActiveAgent((prev) => {
          if (prev && r.agents.some((a) => a.agent_id === prev)) return prev;
          return r.agents[0]?.agent_id ?? null;
        });
      })
      .catch((e) => {
        setData(null);
        setError(
          e instanceof Error ? e.message : "Nie udało się pobrać grafiku.",
        );
      })
      .finally(() => setLoading(false));
  }, [from, to]);

  useEffect(() => {
    load();
  }, [load]);

  const agent: ScheduleAgent | undefined = useMemo(
    () => data?.agents.find((a) => a.agent_id === activeAgent),
    [data, activeAgent],
  );

  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart],
  );

  const dayHours = { start: 8, end: 20 };
  const totalMinutes = (dayHours.end - dayHours.start) * 60;
  const weekLabel = `${weekStart.toLocaleDateString("pl-PL", {
    day: "numeric",
    month: "short",
  })} – ${addDays(weekStart, 6).toLocaleDateString("pl-PL", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })}`;

  return (
    <section className="rounded-agency border border-primary/10 bg-background p-4 sm:p-5">
      <SectionHeader
        title="Grafik agentów"
        description={`Godziny pracy, dyżury i spotkania · ${weekLabel}`}
        actions={
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => setWeekStart((d) => addDays(d, -7))}
              className="rounded-agency border border-primary/15 p-1.5 text-primary hover:bg-primary/5"
              aria-label="Poprzedni tydzień"
            >
              <ChevronLeft size={16} strokeWidth={1.75} aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => setWeekStart(mondayOf())}
              className="rounded-agency border border-primary/15 px-2.5 py-1.5 text-xs font-medium text-primary hover:bg-primary/5"
            >
              Bieżący tydzień
            </button>
            <button
              type="button"
              onClick={() => setWeekStart((d) => addDays(d, 7))}
              className="rounded-agency border border-primary/15 p-1.5 text-primary hover:bg-primary/5"
              aria-label="Następny tydzień"
            >
              <ChevronRight size={16} strokeWidth={1.75} aria-hidden />
            </button>
          </div>
        }
      />

      {admin && data && data.agents.length > 1 ? (
        <div
          className="mb-4 flex flex-wrap gap-1.5"
          role="tablist"
          aria-label="Wybór agenta"
        >
          {data.agents.map((a) => {
            const selected = activeAgent === a.agent_id;
            return (
              <button
                key={a.agent_id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveAgent(a.agent_id)}
                className={[
                  "inline-flex items-center gap-2 rounded-agency border px-2.5 py-1.5 text-xs",
                  selected
                    ? "border-primary bg-primary text-background"
                    : "border-primary/15 text-foreground/70 hover:border-primary/30",
                ].join(" ")}
              >
                <AgentAvatar name={a.name} photo={a.photo_url} size={20} />
                {a.name}
              </button>
            );
          })}
        </div>
      ) : null}

      {loading ? (
        <PanelLoading label="Ładowanie grafiku…" />
      ) : error ? (
        <PanelError message={error} onRetry={load} />
      ) : !agent ? (
        <PanelEmpty>Brak agentów do wyświetlenia.</PanelEmpty>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-4 text-xs text-foreground/50">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-4 rounded-sm bg-primary/20"
                aria-hidden
              />
              Praca
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm bg-accent/50" aria-hidden />
              Dyżur
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm bg-primary" aria-hidden />
              Spotkanie
            </span>
            {agent.work_slots.some((s) => s.is_default) ? (
              <span>Domyślnie 9:00–17:00 (pon–pt)</span>
            ) : null}
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[640px]">
              <div className="mb-1 grid grid-cols-7 gap-1.5">
                {days.map((day, i) => {
                  const isToday = isoDate(day) === isoDate(new Date());
                  return (
                    <div key={isoDate(day)} className="text-center text-xs">
                      <span
                        className={
                          isToday
                            ? "font-semibold text-primary"
                            : "text-foreground/45"
                        }
                      >
                        {WEEKDAYS[i]} {day.getDate()}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {days.map((day, weekday) => {
                  const slots = agent.work_slots.filter(
                    (s) => s.weekday === weekday,
                  );
                  const dayIso = isoDate(day);
                  const appts = agent.appointments.filter((a) =>
                    a.start_time.startsWith(dayIso),
                  );
                  return (
                    <div
                      key={dayIso}
                      className="relative h-52 overflow-hidden rounded-md border border-primary/10 bg-muted/40"
                    >
                      {Array.from({
                        length: dayHours.end - dayHours.start + 1,
                      }).map((_, i) => (
                        <div
                          key={i}
                          className="absolute inset-x-0 border-t border-primary/5"
                          style={{
                            top: `${(i / (dayHours.end - dayHours.start)) * 100}%`,
                          }}
                        />
                      ))}
                      {slots.map((slot, idx) => {
                        const top =
                          ((timeToMinutes(slot.start_time) -
                            dayHours.start * 60) /
                            totalMinutes) *
                          100;
                        const height =
                          ((timeToMinutes(slot.end_time) -
                            timeToMinutes(slot.start_time)) /
                            totalMinutes) *
                          100;
                        return (
                          <div
                            key={`${slot.weekday}-${idx}-${slot.start_time}`}
                            title={`${slot.is_duty ? "Dyżur" : "Praca"} ${slot.start_time}–${slot.end_time}`}
                            className={
                              slot.is_duty
                                ? "absolute inset-x-1 rounded-sm bg-accent/40"
                                : "absolute inset-x-1 rounded-sm bg-primary/15"
                            }
                            style={{
                              top: `${Math.max(0, top)}%`,
                              height: `${Math.max(4, height)}%`,
                            }}
                          />
                        );
                      })}
                      {appts.map((appt) => {
                        const start = new Date(appt.start_time);
                        const end = new Date(appt.end_time);
                        const startMin =
                          start.getHours() * 60 + start.getMinutes();
                        const endMin = end.getHours() * 60 + end.getMinutes();
                        const top =
                          ((startMin - dayHours.start * 60) / totalMinutes) *
                          100;
                        const height =
                          (Math.max(30, endMin - startMin) / totalMinutes) *
                          100;
                        return (
                          <div
                            key={appt.id}
                            title={`${appt.client_name || "Spotkanie"}, ${appt.meeting_type}`}
                            className="absolute inset-x-1 z-10 overflow-hidden rounded-sm bg-primary px-1 py-0.5 text-[9px] leading-tight text-background"
                            style={{
                              top: `${Math.max(0, Math.min(90, top))}%`,
                              height: `${Math.max(12, Math.min(36, height))}%`,
                            }}
                          >
                            <span className="block truncate font-medium">
                              {start.toLocaleTimeString("pl-PL", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}{" "}
                              {appt.client_name || appt.meeting_type}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {agent.appointments.length > 0 ? (
            <div className="mt-4 border-t border-primary/10 pt-3">
              <h3 className="text-sm font-medium text-primary">
                Spotkania: {agent.name}
              </h3>
              <ul className="mt-2 divide-y divide-primary/8">
                {agent.appointments.slice(0, 10).map((a) => {
                  const start = new Date(a.start_time);
                  return (
                    <li
                      key={a.id}
                      className="flex flex-wrap gap-x-3 gap-y-0.5 py-2 text-sm"
                    >
                      <time
                        dateTime={a.start_time}
                        className="w-36 shrink-0 text-xs text-foreground/55"
                      >
                        {start.toLocaleDateString("pl-PL", {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                        })}{" "}
                        {start.toLocaleTimeString("pl-PL", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </time>
                      <span className="font-medium text-foreground">
                        {a.client_name || "Spotkanie"}
                      </span>
                      <span className="text-xs text-foreground/45">
                        {[a.property_title, a.meeting_type]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

export function DashboardInsights() {
  const { user } = useCurrentUser();
  const admin = isAdmin(user);

  return (
    <div className="space-y-6">
      {admin ? <RankingSection /> : null}
      <HotOffersSection admin={admin} />
      <ScheduleSection admin={admin} />
    </div>
  );
}
