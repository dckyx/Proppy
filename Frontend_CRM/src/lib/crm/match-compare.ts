/**
 * Porównanie oferty z wymaganiami klienta w narzędziu matchingu.
 * Odchylenie >15% → bad (czerwony), ≤15% poza zakresem → warn (żółty).
 */

export type MatchFit = "ok" | "warn" | "bad" | "na";

const DEVIATION_WARN = 0.15;

/** Klasy widoczne w trybie jasnym i ciemnym. */
export function matchFitTone(fit: MatchFit): string {
  switch (fit) {
    case "ok":
      return "bg-emerald-500/15 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-300";
    case "warn":
      return "bg-amber-500/20 text-amber-900 dark:bg-amber-400/25 dark:text-amber-200";
    case "bad":
      return "bg-red-500/15 text-red-800 dark:bg-red-400/25 dark:text-red-300";
    default:
      return "bg-foreground/6 text-foreground/55";
  }
}

/**
 * Wartość względem [min, max].
 * Poniżej min / powyżej max: warn jeśli odchylenie ≤15%, bad jeśli >15%.
 */
export function compareToRange(
  value: number | null | undefined,
  min: number | null | undefined,
  max: number | null | undefined,
): MatchFit {
  if (value == null || !Number.isFinite(value)) return "na";
  const hasMin = min != null && Number.isFinite(min);
  const hasMax = max != null && Number.isFinite(max);
  if (!hasMin && !hasMax) return "na";

  if (hasMin && value < (min as number)) {
    const base = min as number;
    if (base <= 0) return "bad";
    const pct = (base - value) / base;
    return pct > DEVIATION_WARN ? "bad" : "warn";
  }
  if (hasMax && value > (max as number)) {
    const base = max as number;
    if (base <= 0) return "bad";
    const pct = (value - base) / base;
    return pct > DEVIATION_WARN ? "bad" : "warn";
  }
  return "ok";
}

export function comparePropertyType(
  actual: string | null | undefined,
  required: string | null | undefined,
): MatchFit {
  if (!required) return "na";
  if (!actual) return "bad";
  return actual === required ? "ok" : "bad";
}

export function formatBudget(
  min: number | null | undefined,
  max: number | null | undefined,
  formatPrice: (n: number) => string,
): string {
  if (min != null && max != null)
    return `${formatPrice(min)} – ${formatPrice(max)}`;
  if (min != null) return `od ${formatPrice(min)}`;
  if (max != null) return `do ${formatPrice(max)}`;
  return "Bez limitu";
}

export function formatAreaRange(
  min: number | null | undefined,
  max: number | null | undefined,
): string {
  if (min != null && max != null) return `${min} – ${max} m²`;
  if (min != null) return `od ${min} m²`;
  if (max != null) return `do ${max} m²`;
  return "Bez limitu";
}
