/**
 * Klasy przycisków — trzy warianty wizualne i dwa rozmiary.
 *
 * Hierarchia (zasada kontrastu): jedna akcja główna na widok (primary),
 * pozostałe są cichsze (secondary / ghost), akcje destrukcyjne — czerwone.
 *
 * Użycie: <button className={buttonClass("primary")}>Zapisz</button>
 */

type Variant = "primary" | "secondary" | "danger" | "ghost";
type Size = "md" | "sm";

const base =
  "inline-flex items-center justify-center gap-2 rounded-agency font-medium " +
  "transition active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 " +
  "focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-40";

const variants: Record<Variant, string> = {
  primary: "bg-primary text-background hover:opacity-90",
  secondary:
    "border border-primary/20 text-foreground/80 hover:border-primary/40 hover:text-primary",
  danger: "border border-red-200 text-red-700 hover:bg-red-50",
  ghost: "text-foreground/65 hover:bg-primary/5 hover:text-primary",
};

const sizes: Record<Size, string> = {
  md: "min-h-10 px-4 py-2 text-sm",
  sm: "min-h-8 px-2.5 py-1.5 text-xs",
};

export function buttonClass(variant: Variant = "secondary", size: Size = "md") {
  return [base, variants[variant], sizes[size]].join(" ");
}
