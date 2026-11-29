/**
 * Kalendarz spotkań (dzień / tydzień) + lista oględzin.
 */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useResource } from "@/lib/core/use-resource";
import { CrmPageHeader } from "@/components/crm/shell/CrmPageHeader";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Eye,
  Plus,
  UserPlus,
  Check,
  ClipboardList,
  Download,
  Users,
} from "@/components/crm/icons";
import {
  Badge,
  EmptyState,
  LoadingState,
  buttonClass,
  useToast,
  SegmentedControl,
  useConfirm,
} from "@/components/crm/ui";
import {
  startOfDay,
  endOfDay,
  startOfWeek,
  addDays,
  sameDay,
  minToPx,
  minutesOf,
  layoutLanes,
  EVENT_STYLE,
  HOURS,
  HOUR_PX,
  SNAP_MIN,
  GRID_START_MIN,
  GRID_END_MIN,
} from "@/components/crm/calendar/calendar-utils";
import { AppointmentPopover, TaskPopover } from "@/components/crm/calendar/EventPopovers";
import { AddToCalendarDialog } from "@/components/crm/calendar/AddToCalendarDialog";
import { useCurrentUser } from "@/components/crm/auth/AuthProvider";
import { CalendarExportDialog } from "@/components/crm/calendar/CalendarExportDialog";
import { listAgents, type CrmAgentOption } from "@/lib/crm/clients";
import { AppointmentDialog } from "@/components/crm/calendar/AppointmentDialog";
import { VIEWING_STATUS_TONES } from "@/components/crm/viewings/viewing-tones";
import { ViewingDialog } from "@/components/crm/viewings/ViewingDialog";
import {
  deleteAppointment,
  listAppointments,
  updateAppointment,
  type CrmAppointment,
} from "@/lib/crm/appointments";
import {
  formatDateTime,
  VIEWING_STATUS_LABELS,
} from "@/lib/crm/pipeline-labels";
import { getViewing, listViewings, type CrmViewing } from "@/lib/crm/viewings";
import { deleteTask, listTasks, updateTask, type CrmTask } from "@/lib/crm/tasks";
import type {
  ViewingStatus,
} from "@/types/crm";
import { AnimatePresence } from "motion/react";

type ViewingDialogState = { viewing: CrmViewing | null; start?: Date } | null;

type Mode = "day" | "week";
type Tab = "calendar" | "viewings";

type DragState = {
  kind: "appt" | "task";
  id: number;
  mode: "move" | "resize";
  startX: number;
  startY: number;
  moved: boolean;
  dayDelta: number;
  minDelta: number;
};

export default function CrmCalendarPage() {
  const { error, success } = useToast();
  const confirm = useConfirm();
  const { user, isAdmin } = useCurrentUser();
  // Czyj kalendarz oglądamy: "me" (zalogowany), id agenta albo "all" (admin: cały zespół)
  const [agent, setAgent] = useState<string>("me");
  const [agents, setAgents] = useState<CrmAgentOption[]>([]);
  const [exportOpen, setExportOpen] = useState(false);
  const [details, setDetails] = useState<{
    appt: CrmAppointment;
    rect: DOMRect;
  } | null>(null);
  const [taskDetails, setTaskDetails] = useState<{
    task: CrmTask;
    rect: DOMRect;
  } | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const agentParam = agent === "me" ? user?.id : agent;
  const [tab, setTab] = useState<Tab>("calendar");
  const [mode, setMode] = useState<Mode>("week");
  const [cursor, setCursor] = useState(() => startOfDay(new Date()));
  // Aktualny czas (odświeżany co minutę): linia „teraz” i przygaszanie minionych spotkań
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  // Okno spotkania: nowe (appointment = null) albo edycja istniejącego
  const [dialog, setDialog] = useState<{
    appointment: CrmAppointment | null;
    start: Date;
  } | null>(null);
  // Zapisane spotkanie: pytamy, czy dodać je do kalendarza w telefonie/komputerze
  const [addToCalendar, setAddToCalendar] = useState<CrmAppointment | null>(null);
  const [viewingDialog, setViewingDialog] = useState<ViewingDialogState>(null);

  const range = useMemo(() => {
    if (mode === "day") {
      return { from: startOfDay(cursor), to: endOfDay(cursor), days: [cursor] };
    }
    const from = startOfWeek(cursor);
    const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
    return { from, to: endOfDay(addDays(from, 6)), days };
  }, [cursor, mode]);

  useEffect(() => {
    listAgents()
      .then((r) => setAgents(r.results))
      .catch(() => setAgents([]));
  }, []);

  const onCalendarTab = tab === "calendar";
  const {
    data: appointments,
    loading,
    reload: loadAppointments,
    setData: setAppointments,
  } = useResource<CrmAppointment[]>(
    () =>
      listAppointments({
        from: range.from.toISOString(),
        to: range.to.toISOString(),
        agent: agentParam,
      }).then((r) => r.results),
    [range.from, range.to, agentParam],
    {
      initial: [],
      resetOnError: true,
      errorMessage: "Nie udało się wczytać spotkań.",
      enabled: onCalendarTab,
    },
  );

  // Zadania z terminem w widocznym zakresie. Błąd nie blokuje kalendarza.
  const { data: tasks, setData: setTasks } = useResource<CrmTask[]>(
    () =>
      listTasks({
        due_from: range.from.toISOString(),
        due_to: range.to.toISOString(),
        agent: agent === "all" ? undefined : agentParam,
      }).then((r) => r.results),
    [range.from, range.to, agent, agentParam],
    { initial: [], resetOnError: true, silent: true, enabled: onCalendarTab },
  );

  async function toggleTask(task: CrmTask) {
    try {
      const updated = await updateTask(task.id, {
        is_completed: !task.is_completed,
      });
      setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
    } catch (e) {
      error(
        "Błąd zadania",
        e instanceof Error ? e.message : "Nie udało się zaktualizować.",
      );
    }
  }

  const { data: viewings, reload: loadViewings } = useResource<CrmViewing[]>(
    () => listViewings({}).then((r) => r.results),
    [],
    {
      initial: [],
      resetOnError: true,
      errorMessage: "Nie udało się wczytać oględzin.",
      enabled: !onCalendarTab,
    },
  );

  function refreshAfterViewing() {
    setViewingDialog(null);
    if (tab === "calendar") void loadAppointments();
    else void loadViewings();
  }

  function openCreate(day?: Date, hour?: number) {
    const base = day ? new Date(day) : new Date(cursor);
    if (hour != null) {
      base.setHours(hour, 0, 0, 0);
    } else {
      // Bez klikniętej godziny: najbliższa pełna godzina dziś albo 9:00 innego dnia
      const now = new Date();
      if (sameDay(base, now)) base.setHours(now.getHours() + 1, 0, 0, 0);
      else base.setHours(9, 0, 0, 0);
    }
    setDialog({ appointment: null, start: base });
  }

  function openEdit(appt: CrmAppointment) {
    if (appt.viewing) {
      void getViewing(appt.viewing)
        .then((viewing) => setViewingDialog({ viewing }))
        .catch((e) =>
          error(
            "Nie wczytano oględzin",
            e instanceof Error ? e.message : "Spróbuj ponownie.",
          ),
        );
      return;
    }
    setDialog({ appointment: appt, start: new Date(appt.start_time) });
  }

  function onAppointmentSaved(appt: CrmAppointment, created: boolean) {
    setAppointments((prev) =>
      created
        ? [...prev, appt]
        : prev.map((a) => (a.id === appt.id ? appt : a)),
    );
    setDialog(null);
    if (created) setAddToCalendar(appt);
  }

  function onAppointmentDeleted(id: number) {
    setAppointments((prev) => prev.filter((a) => a.id !== id));
    setDialog(null);
  }

  function eventsForDay(day: Date) {
    return appointments.filter((a) => sameDay(new Date(a.start_time), day));
  }


  const canEdit = useCallback(
    (a: CrmAppointment) => a.agent === user?.id, // cudzych terminów nie zmienia nikt, także admin
    [user?.id],
  );

  async function removeAppointment(a: CrmAppointment) {
    if (!(await confirm({ title: "Usunąć to spotkanie?", confirmLabel: "Usuń", danger: true }))) return;
    try {
      await deleteAppointment(a.id);
      onAppointmentDeleted(a.id);
      setDetails(null);
    } catch (e) {
      error("Nie usunięto", e instanceof Error ? e.message : "Spróbuj ponownie.");
    }
  }

  /** Przeciąganie (przesunięcie / zmiana długości) — działa na oknie, żeby nie gubić kursora. */
  function startDrag(
    e: React.PointerEvent,
    target: { kind: "appt"; a: CrmAppointment } | { kind: "task"; t: CrmTask },
    mode: "move" | "resize",
    rect: DOMRect,
  ) {
    if (e.button !== 0) return;
    const initial: DragState = {
      kind: target.kind,
      id: target.kind === "appt" ? target.a.id : target.t.id,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      dayDelta: 0,
      minDelta: 0,
    };
    dragRef.current = initial;
    setDrag(initial);
    const colWidth = bodyRef.current
      ? (bodyRef.current.getBoundingClientRect().width -
          56) /
        range.days.length
      : 100;

    const onMove = (ev: PointerEvent) => {
      const cur = dragRef.current;
      if (!cur) return;
      const dx = ev.clientX - cur.startX;
      const dy = ev.clientY - cur.startY;
      const moved = cur.moved || Math.hypot(dx, dy) > 5;
      if (!moved) return;
      const next: DragState = {
        ...cur,
        moved: true,
        dayDelta: mode === "move" ? Math.round(dx / colWidth) : 0,
        minDelta: Math.round(((dy / HOUR_PX) * 60) / SNAP_MIN) * SNAP_MIN,
      };
      dragRef.current = next;
      setDrag(next);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      const fin = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (!fin) return;
      if (!fin.moved) {
        if (target.kind === "appt") setDetails({ appt: target.a, rect });
        else setTaskDetails({ task: target.t, rect });
        return;
      }
      if (target.kind === "appt") void commitDrag(target.a, fin);
      else void commitTaskDrag(target.t, fin);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  async function commitTaskDrag(t: CrmTask, d: DragState) {
    if (!t.due_date || (!d.dayDelta && !d.minDelta)) return;
    const next = new Date(new Date(t.due_date).getTime() + d.minDelta * 60_000);
    next.setDate(next.getDate() + d.dayDelta);
    const before = tasks;
    const due = next.toISOString();
    setTasks((prev) => prev.map((x) => (x.id === t.id ? { ...x, due_date: due } : x)));
    try {
      const saved = await updateTask(t.id, { due_date: due });
      setTasks((prev) => prev.map((x) => (x.id === t.id ? saved : x)));
      success(
        "Zmieniono termin zadania",
        next.toLocaleString("pl-PL", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
      );
    } catch (e) {
      setTasks(before);
      error("Nie przeniesiono zadania", e instanceof Error ? e.message : "Spróbuj ponownie.");
    }
  }

  async function removeTask(t: CrmTask) {
    if (!(await confirm({ title: "Usunąć to zadanie?", confirmLabel: "Usuń", danger: true }))) return;
    try {
      await deleteTask(t.id);
      setTasks((prev) => prev.filter((x) => x.id !== t.id));
      setTaskDetails(null);
    } catch (e) {
      error("Nie usunięto", e instanceof Error ? e.message : "Spróbuj ponownie.");
    }
  }

  async function commitDrag(a: CrmAppointment, d: DragState) {
    if (!d.dayDelta && !d.minDelta) return;
    const start = new Date(a.start_time);
    const end = new Date(a.end_time);
    let ns = start;
    let ne = end;
    if (d.mode === "move") {
      ns = new Date(start.getTime() + d.minDelta * 60_000);
      ns.setDate(ns.getDate() + d.dayDelta);
      ne = new Date(ns.getTime() + (end.getTime() - start.getTime()));
    } else {
      ne = new Date(end.getTime() + d.minDelta * 60_000);
      if (ne.getTime() - start.getTime() < SNAP_MIN * 60_000) {
        ne = new Date(start.getTime() + SNAP_MIN * 60_000);
      }
    }
    const before = appointments;
    const patch = { start_time: ns.toISOString(), end_time: ne.toISOString() };
    // Optymistycznie: kafelek zostaje na nowym miejscu, w razie błędu wraca.
    setAppointments((prev) =>
      prev.map((x) => (x.id === a.id ? { ...x, ...patch } : x)),
    );
    try {
      const saved = await updateAppointment(a.id, patch);
      setAppointments((prev) => prev.map((x) => (x.id === a.id ? saved : x)));
      success(
        "Zmieniono termin",
        `${ns.toLocaleString("pl-PL", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`,
      );
    } catch (e) {
      setAppointments(before);
      error(
        "Nie przeniesiono spotkania",
        e instanceof Error ? e.message : "Spróbuj ponownie.",
      );
    }
  }

  const rangeLabel =
    mode === "day"
      ? cursor.toLocaleDateString("pl-PL", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      : `${range.days[0].toLocaleDateString("pl-PL", { day: "numeric", month: "short" })} – ${range.days[6].toLocaleDateString("pl-PL", { day: "numeric", month: "short", year: "numeric" })}`;

  return (
    <section className="space-y-6">
      <CrmPageHeader
        title="Kalendarz"
        description="Spotkania i zadania z terminem (dzień/tydzień) oraz dziennik oględzin."
        icon={CalendarIcon}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              ariaLabel="Widok"
              value={tab}
              onChange={setTab}
              options={[
                { value: "calendar", label: "Spotkania", icon: CalendarIcon },
                { value: "viewings", label: "Oględziny", icon: Eye },
              ]}
            />
            <button
              type="button"
              onClick={() => setViewingDialog({ viewing: null })}
              className={buttonClass("secondary")}
            >
              <UserPlus size={16} strokeWidth={1.75} aria-hidden />
              Oględziny
            </button>
            {tab === "calendar" ? (
              <button
                type="button"
                onClick={() => openCreate()}
                className={buttonClass("primary")}
              >
                <Plus size={16} strokeWidth={1.75} aria-hidden />
                Spotkanie
              </button>
            ) : null}
          </div>
        }
      />

      {tab === "calendar" ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="inline-flex overflow-hidden rounded-agency border border-primary/15">
                <button
                  type="button"
                  onClick={() =>
                    setCursor((c) => addDays(c, mode === "day" ? -1 : -7))
                  }
                  className="p-2 text-foreground/70 transition-colors hover:bg-primary/5 hover:text-primary"
                  aria-label="Wstecz"
                >
                  <ChevronLeft size={16} strokeWidth={1.75} aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => setCursor(startOfDay(new Date()))}
                  className="border-x border-primary/15 px-3.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/5"
                >
                  Dziś
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCursor((c) => addDays(c, mode === "day" ? 1 : 7))
                  }
                  className="p-2 text-foreground/70 transition-colors hover:bg-primary/5 hover:text-primary"
                  aria-label="Dalej"
                >
                  <ChevronRight size={16} strokeWidth={1.75} aria-hidden />
                </button>
              </div>
              <p className="ml-1 font-heading text-lg font-semibold capitalize text-foreground">
                {rangeLabel}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 text-xs text-foreground/60">
                <Users size={14} aria-hidden />
                <span className="sr-only sm:not-sr-only">Kalendarz:</span>
                <select
                  value={agent}
                  onChange={(e) => setAgent(e.target.value)}
                  aria-label="Kalendarz agenta"
                  className="rounded-agency border border-primary/15 bg-background px-2.5 py-1.5 text-sm text-foreground"
                >
                  <option value="me">Mój kalendarz</option>
                  {isAdmin ? <option value="all">Cały zespół</option> : null}
                  {agents
                    .filter((a) => a.id !== user?.id && (isAdmin || !a.is_owner))
                    .map((a) => (
                      <option key={a.id} value={String(a.id)}>
                        {`${a.first_name} ${a.last_name}`.trim() || a.email}
                      </option>
                    ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => setExportOpen(true)}
                className={buttonClass("secondary")}
              >
                <Download size={16} strokeWidth={1.75} aria-hidden />
                Eksport
              </button>
            <SegmentedControl
              ariaLabel="Zakres kalendarza"
              value={mode}
              onChange={setMode}
              options={[
                { value: "day", label: "Dzień" },
                { value: "week", label: "Tydzień" },
              ]}
            />
            </div>
          </div>

          {loading ? (
            <LoadingState label="Ładowanie kalendarza…" />
          ) : (
            <>
              <div
                className="overflow-x-auto rounded-xl border border-primary/10 bg-background shadow-sm"
                role="region"
                aria-label="Siatka kalendarza, na wąskim ekranie przewijana poziomo"
              >
                <div
                  className="grid min-w-[min(100%,40rem)] md:min-w-[40rem]"
                  role="grid"
                  aria-label={
                    mode === "week" ? "Kalendarz tygodniowy" : "Kalendarz dzienny"
                  }
                  style={{
                    gridTemplateColumns: `3.5rem repeat(${range.days.length}, minmax(0, 1fr))`,
                  }}
                >
                  <div className="border-b border-primary/10 bg-primary/[0.03]" />
                  {range.days.map((day) => {
                    const today = sameDay(day, now);
                    return (
                      <div
                        key={day.toISOString()}
                        className={[
                          "flex flex-col items-center gap-0.5 border-b border-l border-primary/10 px-2 py-2.5",
                          today ? "bg-primary/[0.07]" : "bg-primary/[0.03]",
                        ].join(" ")}
                      >
                        <p
                          className={[
                            "text-[11px] font-medium uppercase tracking-wide",
                            today ? "text-primary" : "text-foreground/45",
                          ].join(" ")}
                        >
                          {day.toLocaleDateString("pl-PL", { weekday: "short" })}
                        </p>
                        <p
                          aria-current={today ? "date" : undefined}
                          className={[
                            "flex h-8 w-8 items-center justify-center rounded-full font-heading text-base font-semibold tabular-nums",
                            today
                              ? "bg-primary text-background shadow-sm"
                              : "text-foreground",
                          ].join(" ")}
                        >
                          {day.getDate()}
                        </p>
                      </div>
                    );
                  })}

                  <div
                    ref={bodyRef}
                    className="relative col-span-full grid"
                    style={{
                      gridTemplateColumns: `3.5rem repeat(${range.days.length}, minmax(0, 1fr))`,
                    }}
                  >
                    <div className="relative" style={{ height: HOURS.length * HOUR_PX }}>
                      {HOURS.map((hour, i) => (
                        <span
                          key={hour}
                          className="absolute right-2 -translate-y-1/2 text-[11px] tabular-nums text-foreground/40"
                          style={{ top: i * HOUR_PX + (i === 0 ? 8 : 0) }}
                        >
                          {String(hour).padStart(2, "0")}:00
                        </span>
                      ))}
                    </div>
                    {range.days.map((day) => {
                      const today = sameDay(day, now);
                      const weekend = day.getDay() === 0 || day.getDay() === 6;
                      const dayEvents = eventsForDay(day);
                      const lanes = layoutLanes(dayEvents);
                      return (
                        <div
                          key={day.toISOString()}
                          role="gridcell"
                          className={[
                            "relative border-l border-primary/[0.07]",
                            today
                              ? "bg-primary/[0.04]"
                              : weekend
                                ? "bg-foreground/[0.02]"
                                : "",
                          ].join(" ")}
                          style={{ height: HOURS.length * HOUR_PX }}
                          onClick={(e) => {
                            if (e.target !== e.currentTarget) return;
                            const y = e.nativeEvent.offsetY;
                            const hour = HOURS[0] + Math.floor(y / HOUR_PX);
                            openCreate(day, Math.min(hour, HOURS[HOURS.length - 1]));
                          }}
                        >
                          {HOURS.map((hour, i) => (
                            <div
                              key={hour}
                              aria-hidden
                              className="pointer-events-none absolute inset-x-0 border-t border-primary/[0.07]"
                              style={{ top: i * HOUR_PX }}
                            />
                          ))}
                          {today &&
                          minutesOf(now) >= GRID_START_MIN &&
                          minutesOf(now) <= GRID_END_MIN ? (
                            <span
                              aria-hidden
                              className="pointer-events-none absolute inset-x-0 z-30 flex items-center"
                              style={{ top: minToPx(minutesOf(now)) }}
                            >
                              <span className="-ml-1 h-2 w-2 rounded-full bg-red-500" />
                              <span className="h-px flex-1 bg-red-500" />
                            </span>
                          ) : null}

                          {dayEvents.map((a) => {
                            const style =
                              EVENT_STYLE[a.meeting_type] ?? EVENT_STYLE.other;
                            const Icon = style.icon;
                            const st = new Date(a.start_time);
                            const en = new Date(a.end_time);
                            const past = en < now;
                            const editable = canEdit(a);
                            const dragging = drag?.kind === "appt" && drag.id === a.id && drag.moved;
                            let sMin = minutesOf(st);
                            let eMin = Math.max(minutesOf(en), sMin + 15);
                            let colShift = 0;
                            if (dragging && drag) {
                              if (drag.mode === "move") {
                                sMin += drag.minDelta;
                                eMin += drag.minDelta;
                                colShift = drag.dayDelta;
                              } else {
                                eMin = Math.max(eMin + drag.minDelta, sMin + SNAP_MIN);
                              }
                            }
                            const top = minToPx(sMin);
                            const height = Math.max(minToPx(eMin) - top, 20);
                            const lane = lanes.get(a.id) ?? { lane: 0, lanes: 1 };
                            const w = 100 / lane.lanes;
                            const clock = (m: number) =>
                              `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
                            return (
                              <div
                                key={a.id}
                                role="button"
                                tabIndex={0}
                                aria-label={`${style.label}: ${a.client_name || a.property_title || ""}, ${clock(sMin)}–${clock(eMin)}`}
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  if (!editable) return;
                                  startDrag(
                                    e,
                                    { kind: "appt", a },
                                    "move",
                                    e.currentTarget.getBoundingClientRect(),
                                  );
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  // Bez prawa edycji nie ma przeciągania, więc klik otwiera szczegóły od razu.
                                  if (!editable)
                                    setDetails({
                                      appt: a,
                                      rect: e.currentTarget.getBoundingClientRect(),
                                    });
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    setDetails({
                                      appt: a,
                                      rect: e.currentTarget.getBoundingClientRect(),
                                    });
                                  }
                                }}
                                className={[
                                  "absolute z-20 overflow-hidden rounded-md border-l-[3px] px-1.5 py-1 text-[11px] font-medium leading-tight text-foreground shadow-sm select-none motion-safe:transition-colors",
                                  editable ? "cursor-grab touch-none" : "cursor-pointer",
                                  dragging
                                    ? "z-40 cursor-grabbing opacity-90 shadow-lg ring-2 ring-primary/40"
                                    : "",
                                  style.box,
                                  past && !dragging ? "opacity-60" : "",
                                  a.status === "cancelled" ? "line-through opacity-50" : "",
                                ].join(" ")}
                                style={{
                                  top,
                                  height,
                                  left: `calc(${lane.lane * w}% + 2px + ${colShift * 100}%)`,
                                  width: `calc(${w}% - 4px)`,
                                }}
                              >
                                <span className="flex items-center gap-1">
                                  <Icon size={11} strokeWidth={2} aria-hidden className="shrink-0 opacity-70" />
                                  <span className="truncate">{a.client_name || style.label}</span>
                                </span>
                                {height >= 36 ? (
                                  <span className="block truncate tabular-nums opacity-70">
                                    {clock(sMin)}–{clock(eMin)}
                                    {a.property_title ? ` · ${a.property_title}` : ""}
                                  </span>
                                ) : null}
                                {editable ? (
                                  <span
                                    aria-hidden
                                    onPointerDown={(e) => {
                                      e.stopPropagation();
                                      startDrag(
                                        e,
                                        { kind: "appt", a },
                                        "resize",
                                        (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect(),
                                      );
                                    }}
                                    className="absolute inset-x-0 bottom-0 h-1.5 cursor-ns-resize"
                                  />
                                ) : null}
                              </div>
                            );
                          })}

                          {tasks
                            .filter(
                              (t) => t.due_date && sameDay(new Date(t.due_date), day),
                            )
                            .map((t) => {
                              const d = new Date(t.due_date!);
                              const editable = t.agent === user?.id;
                              const dragging =
                                drag?.kind === "task" && drag.id === t.id && drag.moved;
                              const sMin = minutesOf(d) + (dragging && drag ? drag.minDelta : 0);
                              const shift = dragging && drag ? drag.dayDelta : 0;
                              return (
                                <div
                                  key={`task-${t.id}`}
                                  role="button"
                                  tabIndex={0}
                                  aria-label={`Zadanie: ${t.title}`}
                                  onPointerDown={(e) => {
                                    e.stopPropagation();
                                    if (!editable) return;
                                    startDrag(
                                      e,
                                      { kind: "task", t },
                                      "move",
                                      e.currentTarget.getBoundingClientRect(),
                                    );
                                  }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (!editable)
                                      setTaskDetails({
                                        task: t,
                                        rect: e.currentTarget.getBoundingClientRect(),
                                      });
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      setTaskDetails({
                                        task: t,
                                        rect: e.currentTarget.getBoundingClientRect(),
                                      });
                                    }
                                  }}
                                  className={[
                                    "absolute z-10 flex h-7 min-w-0 select-none items-center gap-1 overflow-hidden rounded-md border-l-[3px] border-amber-500 bg-amber-500/15 px-1.5 text-[11px] font-medium text-foreground shadow-sm motion-safe:transition-colors hover:bg-amber-500/25",
                                    editable ? "cursor-grab touch-none" : "cursor-pointer",
                                    dragging ? "z-40 cursor-grabbing opacity-90 shadow-lg ring-2 ring-amber-500/50" : "",
                                    t.is_completed ? "line-through opacity-50" : "",
                                  ].join(" ")}
                                  style={{
                                    top: minToPx(sMin),
                                    right: `calc(2px - ${shift * 100}%)`,
                                    width: "58%",
                                  }}
                                >
                                  {t.is_completed ? (
                                    <Check size={11} strokeWidth={2.5} aria-hidden className="shrink-0 text-amber-700" />
                                  ) : (
                                    <ClipboardList size={11} strokeWidth={2} aria-hidden className="shrink-0 opacity-70" />
                                  )}
                                  <span className="truncate">
                                    <span className="tabular-nums opacity-70">
                                      {`${String(Math.floor(sMin / 60) % 24).padStart(2, "0")}:${String(sMin % 60).padStart(2, "0")}`}
                                    </span>{" "}
                                    {t.title}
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
              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-foreground/55">
                {Object.entries(EVENT_STYLE).map(([key, v]) => (
                  <li key={key} className="inline-flex items-center gap-1.5">
                    <span className={`h-2.5 w-2.5 rounded-sm ${v.dot}`} aria-hidden />
                    {v.label}
                  </li>
                ))}
                <li className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" aria-hidden />
                  Zadanie
                </li>
                <li className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-3 rounded bg-red-500" aria-hidden />
                  Teraz
                </li>
              </ul>
            </>
          )}
        </>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-foreground/55">
            Każde oględziny mają swój termin w kalendarzu. Zmiana w jednym
            miejscu aktualizuje drugie.
          </p>
          {viewings.length === 0 ? (
            <EmptyState
              title="Brak oględzin"
              description="Umów pierwsze oględziny przyciskiem „Oględziny” albo z karty oferty."
              icon={Eye}
            />
          ) : (
            <ul className="divide-y divide-primary/8 overflow-hidden rounded-agency border border-primary/10 bg-background">
              {viewings.map((v) => (
                <li key={v.id}>
                  <button
                    type="button"
                    onClick={() => setViewingDialog({ viewing: v })}
                    className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left text-sm transition hover:bg-primary/[0.03]"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-foreground">
                        {v.client_name || `Klient #${v.client}`}
                      </span>
                      <span className="block text-xs text-foreground/50">
                        {formatDateTime(v.viewing_date)} ·{" "}
                        {v.property_title || `Oferta #${v.property}`}
                      </span>
                      {v.client_feedback ? (
                        <span className="mt-1 block text-xs italic text-foreground/60">
                          „{v.client_feedback}”
                        </span>
                      ) : null}
                    </span>
                    {v.price_offered != null ? (
                      <span className="text-xs tabular-nums text-foreground/60">
                        {Number(v.price_offered).toLocaleString("pl-PL")} PLN
                      </span>
                    ) : null}
                    <Badge
                      tone={
                        VIEWING_STATUS_TONES[v.status as ViewingStatus] ??
                        "neutral"
                      }
                    >
                      {VIEWING_STATUS_LABELS[v.status as ViewingStatus] ??
                        v.status}
                    </Badge>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <AnimatePresence>
        {viewingDialog ? (
          <ViewingDialog
            key="viewing"
            viewing={viewingDialog.viewing}
            defaultStart={viewingDialog.start}
            onClose={() => setViewingDialog(null)}
            onSaved={refreshAfterViewing}
            onDeleted={refreshAfterViewing}
          />
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {dialog ? (
          <AppointmentDialog
            key={dialog.appointment?.id ?? "new"}
            appointment={dialog.appointment}
            defaultStart={dialog.start}
            onClose={() => setDialog(null)}
            onSaved={onAppointmentSaved}
            onDeleted={onAppointmentDeleted}
            onAddToCalendar={(appt) => {
              setDialog(null);
              setAddToCalendar(appt);
            }}
          />
        ) : null}
      </AnimatePresence>
      {addToCalendar ? (
        <AddToCalendarDialog
          appointment={addToCalendar}
          onClose={() => setAddToCalendar(null)}
        />
      ) : null}
      {exportOpen ? (
        <CalendarExportDialog
          agent={agent}
          onClose={() => setExportOpen(false)}
        />
      ) : null}
      {taskDetails ? (
        <TaskPopover
          task={taskDetails.task}
          rect={taskDetails.rect}
          editable={taskDetails.task.agent === user?.id}
          onClose={() => setTaskDetails(null)}
          onToggle={() => {
            const t = taskDetails.task;
            setTaskDetails(null);
            void toggleTask(t);
          }}
          onDelete={() => void removeTask(taskDetails.task)}
        />
      ) : null}
      {details ? (
        <AppointmentPopover
          appt={details.appt}
          rect={details.rect}
          editable={canEdit(details.appt)}
          onClose={() => setDetails(null)}
          onOpen={() => {
            const a = details.appt;
            setDetails(null);
            openEdit(a);
          }}
          onDelete={() => void removeAppointment(details.appt)}
          onExport={() => {
            const a = details.appt;
            setDetails(null);
            setAddToCalendar(a);
          }}
        />
      ) : null}
    </section>
  );
}
