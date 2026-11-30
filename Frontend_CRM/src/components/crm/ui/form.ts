/** Wspólne style pól formularza w panelu CRM */

export const inputClass = [
  "mt-1 block min-h-10 w-full rounded-md border border-primary/15 bg-background",
  "px-3 py-2 text-sm text-foreground placeholder:text-foreground/35",
  "outline-none transition",
  "focus:border-primary/50 focus:ring-2 focus:ring-primary/15",
  "disabled:cursor-not-allowed disabled:opacity-50",
].join(" ");

/** Podpis nad polem, mniejszy i spokojniejszy od treści */
export const labelTextClass = "text-xs font-medium text-foreground/65";

/** Pole wyboru (checkbox albo radio) o jednakowym rozmiarze i kolorze akcentu */
export const checkboxClass =
  "h-4 w-4 shrink-0 rounded border-primary/30 accent-[var(--agency-primary)]";
