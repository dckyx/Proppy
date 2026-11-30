/** Okno z pytaniem "Dodać spotkanie do innego kalendarza?", pokazuje się po zapisaniu nowego spotkania */
"use client";

import { Modal, buttonClass } from "@/components/crm/ui";
import {
  appointmentTitle,
  googleCalendarUrl,
  icsDownloadUrl,
} from "@/lib/crm/calendar-export";
import type { Appointment } from "@/types/crm";

export function AddToCalendarDialog({
  appointment,
  onClose,
}: {
  appointment: Appointment;
  onClose: () => void;
}) {
  const when = new Date(appointment.start_time).toLocaleString("pl-PL", {
    dateStyle: "long",
    timeStyle: "short",
  });

  return (
    <Modal
      size="sm"
      title="Dodać spotkanie do innego kalendarza?"
      subtitle={
        <>
          {appointmentTitle(appointment)}
          <br />
          {when}. Przypomnienie godzinę przed ustawimy automatycznie.
        </>
      }
      onClose={onClose}
    >
      <div className="flex flex-col gap-2">
        <a
          href={icsDownloadUrl(appointment.id)}
          download
          onClick={onClose}
          className={buttonClass("primary", "md")}
        >
          Apple / Windows / Android (plik .ics)
        </a>
        <a
          href={googleCalendarUrl(appointment)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onClose}
          className={buttonClass("secondary", "md")}
        >
          Kalendarz Google
        </a>
        <button type="button" onClick={onClose} className={buttonClass("ghost", "md")}>
          Nie, dziękuję
        </button>
      </div>
    </Modal>
  );
}
