/**
 * Umawianie spotkania z autorem leada prosto z karty leada.
 * Oferta jest ta, o którą pyta lead; klient powstaje automatycznie.
 */
"use client";

import { useState } from "react";
import { CalendarCheck, Loader2 } from "@/components/crm/icons";
import { buttonClass, FormField, inputClass, Modal, useToast } from "@/components/crm/ui";
import { scheduleLeadMeeting, type CrmLead } from "@/lib/crm/leads";
import { fromLocalInputValue, toLocalInputValue } from "@/lib/crm/pipeline-labels";
import type { Appointment } from "@/types/crm";

const TYPES = [
  { value: "viewing", label: "Oględziny" },
  { value: "meeting", label: "Spotkanie" },
  { value: "call", label: "Telefon" },
] as const;

const DURATIONS = [
  { minutes: 30, label: "30 min" },
  { minutes: 60, label: "1 godz." },
  { minutes: 90, label: "1,5 godz." },
  { minutes: 120, label: "2 godz." },
];

/** Najbliższa pełna godzina, żeby pole nie startowało od „teraz”. */
function nextFullHour(): string {
  const d = new Date();
  d.setHours(d.getHours() + 1, 0, 0, 0);
  return toLocalInputValue(d.toISOString());
}

export function LeadMeetingDialog({
  lead,
  onClose,
  onScheduled,
}: {
  lead: CrmLead;
  onClose: () => void;
  onScheduled: (lead: CrmLead, appointment: Appointment) => void;
}) {
  const { success, error } = useToast();
  const [type, setType] = useState<(typeof TYPES)[number]["value"]>("viewing");
  const [start, setStart] = useState(nextFullHour);
  const [duration, setDuration] = useState(60);
  const [notify, setNotify] = useState(false);
  const [saving, setSaving] = useState(false);

  const willConvert = lead.status !== "converted";

  async function save() {
    if (!start) {
      error("Brak terminu", "Podaj datę i godzinę spotkania.");
      return;
    }
    const startDate = new Date(start);
    setSaving(true);
    try {
      const result = await scheduleLeadMeeting(lead.id, {
        start_time: fromLocalInputValue(start),
        end_time: new Date(startDate.getTime() + duration * 60000).toISOString(),
        meeting_type: type,
        notify_client: notify && Boolean(lead.email),
      });
      success(
        "Umówiono spotkanie",
        willConvert ? "Lead został klientem, termin jest w kalendarzu." : "Termin jest w kalendarzu.",
      );
      if (notify && lead.email) {
        if (result.appointment.client_email_sent)
          success("Wysłano", `E-mail z terminem poszedł na ${lead.email}.`);
        else
          error("Nie wysłano e-maila", "Spotkanie jest zapisane, ale wiadomość nie wyszła.");
      }
      onScheduled(result.lead, result.appointment);
    } catch (e) {
      error("Nie zapisano", e instanceof Error ? e.message : "Spróbuj ponownie.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title="Umów spotkanie"
      subtitle={`${lead.name} · ${lead.property_title || `oferta #${lead.property}`}`}
      onClose={onClose}
      footer={
        <>
          <span />
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className={buttonClass("ghost")}>
              Anuluj
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void save()}
              className={buttonClass("primary")}
            >
              {saving ? (
                <Loader2 size={16} strokeWidth={1.75} className="animate-spin" aria-hidden />
              ) : (
                <CalendarCheck size={16} strokeWidth={1.75} aria-hidden />
              )}
              Umów
            </button>
          </div>
        </>
      }
    >
      {willConvert ? (
        <p className="rounded-agency bg-primary/[0.05] px-3 py-2 text-sm text-foreground/70">
          Autor zapytania zostanie dodany do klientów (kupujący), a lead
          oznaczony jako skonwertowany.
        </p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
        <FormField label="Termin *">
          <input
            type="datetime-local"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            className={inputClass}
          />
        </FormField>
        <FormField label="Czas trwania">
          <select
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
            className={inputClass}
          >
            {DURATIONS.map((d) => (
              <option key={d.minutes} value={d.minutes}>
                {d.label}
              </option>
            ))}
          </select>
        </FormField>
      </div>
      <FormField label="Rodzaj">
        <select
          value={type}
          onChange={(e) => setType(e.target.value as typeof type)}
          className={inputClass}
        >
          {TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </FormField>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={notify}
          disabled={!lead.email}
          onChange={(e) => setNotify(e.target.checked)}
          className="mt-0.5"
        />
        <span>
          Wyślij e-mail z terminem{lead.email ? ` na ${lead.email}` : ""}
          <span className="block text-[11px] text-foreground/50">
            {lead.email
              ? "Termin, opis oferty z linkiem i dane opiekuna."
              : "Lead nie podał adresu e-mail, więc nie ma dokąd wysłać wiadomości."}
          </span>
        </span>
      </label>
    </Modal>
  );
}
