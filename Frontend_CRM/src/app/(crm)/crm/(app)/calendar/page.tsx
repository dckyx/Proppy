/**
 * Kalendarz spotkań (dzień / tydzień) + lista oględzin.
 */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CrmPageHeader } from "@/components/crm/CrmPageHeader";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
  Plus,
  Trash2,
  UserPlus,
} from "@/components/crm/icons";
import { ClientPicker } from "@/components/crm/clients/ClientSearchInput";
import { PropertyPicker } from "@/components/crm/properties/PropertyPicker";
import {
  Badge,
  EmptyState,
  FormField,
  LoadingState,
  Modal,
  buttonClass,
  inputClass,
  useToast,
} from "@/components/crm/ui";
import { VIEWING_STATUS_TONES } from "@/components/crm/viewings/viewing-tones";
import { ViewingDialog } from "@/components/crm/viewings/ViewingDialog";
import {
  createAppointment,
  deleteAppointment,
  listAppointments,
  updateAppointment,
  type CrmAppointment,
} from "@/lib/crm/appointments";
import {
  APPOINTMENT_STATUS_LABELS,
  formatDateTime,
  fromLocalInputValue,
  MEETING_TYPE_LABELS,
  toLocalInputValue,
  VIEWING_STATUS_LABELS,
} from "@/lib/crm/pipeline-labels";
import { getViewing, listViewings, type CrmViewing } from "@/lib/crm/viewings";
import type {
  AppointmentStatus,
  MeetingType,
  ViewingStatus,
} from "@/types/crm";
import { AnimatePresence } from "motion/react";

type ViewingDialogState = { viewing: CrmViewing | null; start?: Date } | null;

type Mode = "day" | "week";
type Tab = "calendar" | "viewings";

function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function endOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

function startOfWeek(d: Date) {
  const x = startOfDay(d);
  const day = x.getDay();
  const diff = day === 0 ? -6 : 1 - day; // poniedziałek
  x.setDate(x.getDate() + diff);
  return x;
}

function addDays(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

function sameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

const HOURS = Array.from({ length: 15 }, (_, i) => i + 8); // 8–22 — wieczorne oględziny też widać

export default function CrmCalendarPage() {
  const { success, error } = useToast();
  const [tab, setTab] = useState<Tab>("calendar");
  const [mode, setMode] = useState<Mode>("week");
  const [cursor, setCursor] = useState(() => startOfDay(new Date()));
  const [appointments, setAppointments] = useState<CrmAppointment[]>([]);
  const [viewings, setViewings] = useState<CrmViewing[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<CrmAppointment | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [viewingDialog, setViewingDialog] = useState<ViewingDialogState>(null);

  // Form state
  const [formClient, setFormClient] = useState<number | null>(null);
  const [formProperty, setFormProperty] = useState<number | null>(null);
  const [formStart, setFormStart] = useState("");
  const [formEnd, setFormEnd] = useState("");
  const [formType, setFormType] = useState<MeetingType>("meeting");
  const [formStatus, setFormStatus] = useState<AppointmentStatus>("scheduled");

  const range = useMemo(() => {
    if (mode === "day") {
      return { from: startOfDay(cursor), to: endOfDay(cursor), days: [cursor] };
    }
    const from = startOfWeek(cursor);
    const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
    return { from, to: endOfDay(addDays(from, 6)), days };
  }, [cursor, mode]);

  const loadAppointments = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listAppointments({
        from: range.from.toISOString(),
        to: range.to.toISOString(),
      });
      setAppointments(data.results);
    } catch (e) {
      error(
        "Błąd kalendarza",
        e instanceof Error ? e.message : "Nie udało się wczytać spotkań.",
      );
      setAppointments([]);
    } finally {
      setLoading(false);
    }
  }, [range.from, range.to, error]);

  const loadViewings = useCallback(async () => {
    try {
      const data = await listViewings({});
      setViewings(data.results);
    } catch (e) {
      error(
        "Błąd oględzin",
        e instanceof Error ? e.message : "Nie udało się wczytać oględzin.",
      );
      setViewings([]);
    }
  }, [error]);

  useEffect(() => {
    if (tab === "calendar") void loadAppointments();
    else void loadViewings();
  }, [tab, loadAppointments, loadViewings]);

  function refreshAfterViewing() {
    setViewingDialog(null);
    if (tab === "calendar") void loadAppointments();
    else void loadViewings();
  }

  function openCreate(day?: Date, hour?: number) {
    const base = day ? new Date(day) : new Date(cursor);
    if (hour != null) base.setHours(hour, 0, 0, 0);
    else if (!day) base.setMinutes(0, 0, 0);
    const end = new Date(base);
    end.setHours(base.getHours() + 1);
    setSelected(null);
    setFormClient(null);
    setFormProperty(null);
    setFormStart(toLocalInputValue(base.toISOString()));
    setFormEnd(toLocalInputValue(end.toISOString()));
    setFormType("meeting");
    setFormStatus("scheduled");
    setShowForm(true);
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
    setSelected(appt);
    setFormClient(appt.client);
    setFormProperty(appt.property);
    setFormStart(toLocalInputValue(appt.start_time));
    setFormEnd(toLocalInputValue(appt.end_time));
    setFormType((appt.meeting_type as MeetingType) || "meeting");
    setFormStatus((appt.status as AppointmentStatus) || "scheduled");
    setShowForm(true);
  }

  async function saveForm() {
    if (!formClient || !formStart || !formEnd) {
      error("Brak danych", "Klient oraz godziny są wymagane.");
      return;
    }
    if (formType === "viewing" && !formProperty) {
      error("Brak oferty", "Oględziny muszą dotyczyć konkretnej oferty.");
      return;
    }
    setSaving(true);
    try {
      const body = {
        client: formClient,
        property: formProperty,
        start_time: fromLocalInputValue(formStart),
        end_time: fromLocalInputValue(formEnd),
        meeting_type: formType,
        status: formStatus,
      };
      if (selected) {
        const updated = await updateAppointment(selected.id, body);
        setAppointments((prev) =>
          prev.map((a) => (a.id === selected.id ? updated : a)),
        );
        success("Zapisano", "Spotkanie zaktualizowane.");
      } else {
        const created = await createAppointment(body);
        setAppointments((prev) => [...prev, created]);
        success(
          "Dodano",
          created.viewing
            ? "Oględziny w kalendarzu i w dzienniku oferty."
            : "Nowe spotkanie w kalendarzu.",
        );
      }
      setShowForm(false);
      setSelected(null);
    } catch (e) {
      error(
        "Błąd",
        e instanceof Error ? e.message : "Nie udało się zapisać spotkania.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function removeAppt(id: number) {
    if (!window.confirm("Usunąć spotkanie?")) return;
    try {
      await deleteAppointment(id);
      setAppointments((prev) => prev.filter((a) => a.id !== id));
      setShowForm(false);
      setSelected(null);
      success("Usunięto", "Spotkanie usunięte.");
    } catch (e) {
      error("Błąd", e instanceof Error ? e.message : "Nie udało się usunąć.");
    }
  }

  function eventsForDay(day: Date) {
    return appointments.filter((a) => sameDay(new Date(a.start_time), day));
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
        description="Spotkania dzień/tydzień oraz dziennik oględzin."
        icon={CalendarIcon}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-agency border border-primary/15 p-0.5">
              <button
                type="button"
                onClick={() => setTab("calendar")}
                className={[
                  "rounded-md px-3 py-1.5 text-xs font-medium",
                  tab === "calendar"
                    ? "bg-primary text-background"
                    : "text-primary",
                ].join(" ")}
              >
                Spotkania
              </button>
              <button
                type="button"
                onClick={() => setTab("viewings")}
                className={[
                  "inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium",
                  tab === "viewings"
                    ? "bg-primary text-background"
                    : "text-primary",
                ].join(" ")}
              >
                <Eye size={14} strokeWidth={1.75} aria-hidden />
                Oględziny
              </button>
            </div>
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
              <button
                type="button"
                onClick={() =>
                  setCursor((c) => addDays(c, mode === "day" ? -1 : -7))
                }
                className="rounded-agency border border-primary/15 p-2"
                aria-label="Wstecz"
              >
                <ChevronLeft size={16} strokeWidth={1.75} aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => setCursor(startOfDay(new Date()))}
                className="rounded-agency border border-primary/15 px-3 py-1.5 text-xs font-medium text-primary"
              >
                Dziś
              </button>
              <button
                type="button"
                onClick={() =>
                  setCursor((c) => addDays(c, mode === "day" ? 1 : 7))
                }
                className="rounded-agency border border-primary/15 p-2"
                aria-label="Dalej"
              >
                <ChevronRight size={16} strokeWidth={1.75} aria-hidden />
              </button>
              <p className="ml-2 text-sm font-medium capitalize text-primary">
                {rangeLabel}
              </p>
            </div>
            <div className="inline-flex rounded-agency border border-primary/15 p-0.5">
              <button
                type="button"
                onClick={() => setMode("day")}
                className={[
                  "rounded-md px-3 py-1.5 text-xs font-medium",
                  mode === "day"
                    ? "bg-primary text-background"
                    : "text-primary",
                ].join(" ")}
              >
                Dzień
              </button>
              <button
                type="button"
                onClick={() => setMode("week")}
                className={[
                  "rounded-md px-3 py-1.5 text-xs font-medium",
                  mode === "week"
                    ? "bg-primary text-background"
                    : "text-primary",
                ].join(" ")}
              >
                Tydzień
              </button>
            </div>
          </div>

          {loading ? (
            <LoadingState label="Ładowanie kalendarza…" />
          ) : (
            <div
              className="overflow-x-auto rounded-agency border border-primary/10 bg-background"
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
                <div className="border-b border-primary/10" />
                {range.days.map((day) => (
                  <div
                    key={day.toISOString()}
                    className="border-b border-l border-primary/10 px-2 py-2 text-center"
                  >
                    <p className="text-[11px] uppercase tracking-wide text-foreground/45">
                      {day.toLocaleDateString("pl-PL", { weekday: "short" })}
                    </p>
                    <p
                      className={[
                        "font-heading text-sm font-semibold",
                        sameDay(day, new Date())
                          ? "text-primary"
                          : "text-foreground",
                      ].join(" ")}
                    >
                      {day.getDate()}
                    </p>
                  </div>
                ))}

                {HOURS.map((hour) => (
                  <div key={hour} className="contents">
                    <div className="border-b border-primary/8 px-1 py-3 text-right text-[11px] tabular-nums text-foreground/40">
                      {String(hour).padStart(2, "0")}:00
                    </div>
                    {range.days.map((day) => {
                      const cellEvents = eventsForDay(day).filter((a) => {
                        const h = new Date(a.start_time).getHours();
                        return h === hour;
                      });
                      return (
                        <button
                          key={`${day.toISOString()}-${hour}`}
                          type="button"
                          onClick={() => openCreate(day, hour)}
                          className="min-h-[3.25rem] border-b border-l border-primary/8 p-1 text-left transition hover:bg-primary/[0.03]"
                        >
                          <div className="flex flex-col gap-1">
                            {cellEvents.map((a) => (
                              <span
                                key={a.id}
                                role="link"
                                tabIndex={0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEdit(a);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.stopPropagation();
                                    openEdit(a);
                                  }
                                }}
                                title={
                                  a.meeting_type === "viewing"
                                    ? `Oględziny: ${a.property_title ?? ""}`
                                    : undefined
                                }
                                className={[
                                  "flex items-center gap-1 truncate rounded px-1.5 py-1 text-[11px] font-medium",
                                  a.meeting_type === "viewing"
                                    ? "bg-accent/25 text-foreground"
                                    : "bg-primary/10 text-primary",
                                  a.status === "cancelled"
                                    ? "line-through opacity-60"
                                    : "",
                                ].join(" ")}
                              >
                                {a.meeting_type === "viewing" ? (
                                  <Eye
                                    size={11}
                                    strokeWidth={2}
                                    aria-hidden
                                    className="shrink-0"
                                  />
                                ) : null}
                                <span className="truncate">
                                  {new Date(a.start_time).toLocaleTimeString(
                                    "pl-PL",
                                    { hour: "2-digit", minute: "2-digit" },
                                  )}{" "}
                                  {a.client_name || "Spotkanie"}
                                </span>
                              </span>
                            ))}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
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
        {showForm ? (
          <Modal
            key="appointment"
            title={selected ? "Edytuj spotkanie" : "Nowe spotkanie"}
            subtitle={
              selected ? (
                <>
                  <Link
                    href={`/crm/clients/${selected.client}`}
                    className="text-primary hover:underline"
                  >
                    Otwórz klienta
                  </Link>
                  {selected.property ? (
                    <>
                      {" · "}
                      <Link
                        href={`/crm/properties/${selected.property}`}
                        className="text-primary hover:underline"
                      >
                        Oferta
                      </Link>
                    </>
                  ) : null}
                </>
              ) : undefined
            }
            onClose={() => {
              setShowForm(false);
              setSelected(null);
            }}
            footer={
              <>
                {selected ? (
                  <button
                    type="button"
                    onClick={() => void removeAppt(selected.id)}
                    className={`${buttonClass("ghost", "sm")} text-red-700`}
                  >
                    <Trash2 size={14} strokeWidth={1.75} aria-hidden />
                    Usuń
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowForm(false);
                      setSelected(null);
                    }}
                    className={buttonClass("ghost")}
                  >
                    Anuluj
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void saveForm()}
                    className={buttonClass("primary")}
                  >
                    {saving ? (
                      <Loader2
                        size={16}
                        strokeWidth={1.75}
                        className="animate-spin"
                        aria-hidden
                      />
                    ) : null}
                    Zapisz
                  </button>
                </div>
              </>
            }
          >
            <ClientPicker
              label="Klient *"
              value={formClient}
              onChange={(id) => setFormClient(id)}
            />
            <PropertyPicker
              label={formType === "viewing" ? "Oferta *" : "Oferta"}
              value={formProperty}
              onChange={(id) => setFormProperty(id)}
              hint={
                formType === "viewing"
                  ? "Oględziny trafią też do dziennika oględzin tej oferty."
                  : undefined
              }
            />
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Start">
                <input
                  type="datetime-local"
                  value={formStart}
                  onChange={(e) => setFormStart(e.target.value)}
                  className={inputClass}
                />
              </FormField>
              <FormField label="Koniec">
                <input
                  type="datetime-local"
                  value={formEnd}
                  onChange={(e) => setFormEnd(e.target.value)}
                  className={inputClass}
                />
              </FormField>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Typ">
                <select
                  value={formType}
                  onChange={(e) => setFormType(e.target.value as MeetingType)}
                  className={inputClass}
                >
                  {(Object.keys(MEETING_TYPE_LABELS) as MeetingType[]).map(
                    (t) => (
                      <option key={t} value={t}>
                        {MEETING_TYPE_LABELS[t]}
                      </option>
                    ),
                  )}
                </select>
              </FormField>
              <FormField label="Status">
                <select
                  value={formStatus}
                  onChange={(e) =>
                    setFormStatus(e.target.value as AppointmentStatus)
                  }
                  className={inputClass}
                >
                  {(
                    Object.keys(
                      APPOINTMENT_STATUS_LABELS,
                    ) as AppointmentStatus[]
                  ).map((st) => (
                    <option key={st} value={st}>
                      {APPOINTMENT_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>
          </Modal>
        ) : null}
      </AnimatePresence>
    </section>
  );
}
