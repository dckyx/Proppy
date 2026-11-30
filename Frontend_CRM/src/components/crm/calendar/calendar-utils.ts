/** Funkcje pomocnicze i stałe kalendarza: daty, siatka godzin, wygląd kafelków i układ nakładających się spotkań */
import { Building2, Clock, Eye, Phone, Users } from "@/components/crm/icons";
import type { CrmAppointment } from "@/lib/crm/appointments";

export function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function endOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

export function startOfWeek(d: Date) {
  const x = startOfDay(d);
  const day = x.getDay();
  const diff = day === 0 ? -6 : 1 - day; // poniedziałek
  x.setDate(x.getDate() + diff);
  return x;
}

export function addDays(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function sameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** Wygląd kafelka spotkania zależny od rodzaju: kolor i ikona */
export const EVENT_STYLE: Record<
  string,
  { box: string; dot: string; icon: typeof Eye; label: string }
> = {
  viewing: {
    box: "border-accent bg-accent/20 hover:bg-accent/30",
    dot: "bg-accent",
    icon: Eye,
    label: "Oględziny",
  },
  meeting: {
    box: "border-primary bg-primary/10 hover:bg-primary/15",
    dot: "bg-primary",
    icon: Users,
    label: "Spotkanie",
  },
  call: {
    box: "border-sky-500 bg-sky-500/10 hover:bg-sky-500/15",
    dot: "bg-sky-500",
    icon: Phone,
    label: "Telefon",
  },
  acquisition: {
    box: "border-violet-500 bg-violet-500/10 hover:bg-violet-500/15",
    dot: "bg-violet-500",
    icon: Building2,
    label: "Pozyskowe",
  },
  other: {
    box: "border-foreground/30 bg-foreground/[0.06] hover:bg-foreground/10",
    dot: "bg-foreground/40",
    icon: Clock,
    label: "Inne",
  },
};

export const HOURS = Array.from({ length: 17 }, (_, i) => i + 6); // 6–22: wczesne i wieczorne spotkania też widać
export const HOUR_PX = 56; // wysokość godziny w siatce
export const SNAP_MIN = 15; // przeciąganie co 15 minut
export const GRID_START_MIN = HOURS[0] * 60;
export const GRID_END_MIN = (HOURS[HOURS.length - 1] + 1) * 60;

/** Zamienia minuty od północy na piksele w kolumnie dnia (przycięte do siatki) */
export function minToPx(min: number) {
  const m = Math.min(Math.max(min, GRID_START_MIN), GRID_END_MIN);
  return ((m - GRID_START_MIN) / 60) * HOUR_PX;
}

export function minutesOf(d: Date) {
  return d.getHours() * 60 + d.getMinutes();
}

/** Układa nakładające się spotkania obok siebie (w kolumnach w obrębie grupy) */
export function layoutLanes(items: CrmAppointment[]) {
  const sorted = [...items].sort(
    (a, b) => +new Date(a.start_time) - +new Date(b.start_time),
  );
  const result = new Map<number, { lane: number; lanes: number }>();
  let group: CrmAppointment[] = [];
  let groupEnd = 0;
  const flush = () => {
    const ends: number[] = [];
    const placed = group.map((a) => {
      const st = +new Date(a.start_time);
      let lane = ends.findIndex((e) => e <= st);
      if (lane === -1) lane = ends.length;
      ends[lane] = +new Date(a.end_time);
      return { a, lane };
    });
    placed.forEach(({ a, lane }) =>
      result.set(a.id, { lane, lanes: ends.length }),
    );
    group = [];
  };
  for (const a of sorted) {
    const st = +new Date(a.start_time);
    if (group.length && st >= groupEnd) flush();
    group.push(a);
    groupEnd = Math.max(groupEnd, +new Date(a.end_time));
  }
  if (group.length) flush();
  return result;
}
