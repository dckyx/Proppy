/**
 * Pulpit: grafik tygodnia agentów.
 */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "@/components/crm/icons";
import {
  getDashboardSchedule,
  type ScheduleAgent,
  type ScheduleResponse,
} from "@/lib/crm/dashboard";
import { PanelEmpty, PanelError, PanelLoading } from "../asyncState";
import {
  AgentAvatar,
  SectionHeader,
  WEEKDAYS,
  addDays,
  isoDate,
  mondayOf,
  timeToMinutes,
} from "./insights-utils";

export function ScheduleSection({ admin }: { admin: boolean }) {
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
