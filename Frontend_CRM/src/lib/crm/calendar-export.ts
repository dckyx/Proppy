/**
 * Dodawanie spotkania do zewnętrznego kalendarza.
 * Plik .ics otwiera się w Apple Calendar, Kalendarzu Windows/Outlooku i Androidzie
 * (przypomnienie godzinę przed jest w pliku). Google Calendar ma własny link.
 */

import type { Appointment } from "@/types/crm";

const MEETING_LABEL: Record<string, string> = {
  viewing: "Oględziny",
  meeting: "Spotkanie",
  call: "Telefon",
  other: "Wydarzenie",
  acquisition: "Spotkanie pozyskowe",
};

/** Ten sam szablon tytułu co w backendzie: „<Rodzaj>: <oferta> z <klient>”. */
export function appointmentTitle(appt: Appointment): string {
  const parts = [MEETING_LABEL[appt.meeting_type] ?? "Spotkanie"];
  if (appt.property_title) parts.push(appt.property_title);
  else if (appt.address) parts.push(appt.address);
  let title = parts.join(": ");
  if (appt.client_name) title += ` z ${appt.client_name}`;
  return title;
}

export function icsDownloadUrl(id: number): string {
  return `/api/crm/appointments/${id}/ics`;
}

function googleDate(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export function googleCalendarUrl(appt: Appointment): string {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: appointmentTitle(appt),
    dates: `${googleDate(appt.start_time)}/${googleDate(appt.end_time)}`,
    details: appt.client_name ? `Klient: ${appt.client_name}` : "",
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
