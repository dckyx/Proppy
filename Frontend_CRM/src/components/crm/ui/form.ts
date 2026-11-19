/**
 * Wspólne style pól formularza w panelu CRM.
 *
 * Jedno miejsce zamiast kopii w każdym pliku — dzięki temu wszystkie
 * formularze wyglądają tak samo (heurystyka Nielsena: spójność i standardy).
 *
 * Wysokość min. 40 px ułatwia trafienie palcem na telefonie (prawo Fittsa).
 */

export const inputClass = [
  "mt-1 block min-h-10 w-full rounded-md border border-primary/15 bg-background",
  "px-3 py-2 text-sm text-foreground placeholder:text-foreground/35",
  "outline-none transition",
  "focus:border-primary/50 focus:ring-2 focus:ring-primary/15",
  "disabled:cursor-not-allowed disabled:opacity-50",
].join(" ");

/** Etykieta nad polem — mniejsza i spokojniejsza od treści. */
export const labelTextClass = "text-xs font-medium text-foreground/65";

/** Pole wyboru (checkbox / radio) — jednolity rozmiar i kolor akcentu. */
export const checkboxClass =
  "h-4 w-4 shrink-0 rounded border-primary/30 accent-[var(--agency-primary)]";
