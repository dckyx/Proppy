"use client";

import { useId, type ReactNode } from "react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import {
  Filter,
  RotateCcw,
  Search,
  type LucideIcon,
} from "@/components/crm/icons";
import { Avatar } from "@/components/crm/ui/Avatar";
import { inputClass } from "@/components/crm/ui/form";

/** Etykieta nad polem lub grupą filtrów w pasku. */
const filterLabelClass =
  "text-[11px] font-semibold uppercase tracking-wide text-foreground/45";
import { copy, useLocale } from "@/lib/i18n";

type FilterBarProps = {
  children: ReactNode;
  /** Liczba wyników po filtrach — pokazywana po prawej stronie. */
  resultCount?: number;
  /** Czy jakiś filtr jest aktywny (wtedy pojawia się „Wyczyść”). */
  hasActiveFilters?: boolean;
  onReset?: () => void;
};

/**
 * Pasek filtrów nad listą: karta z nagłówkiem (tytuł, licznik wyników,
 * „Wyczyść”) i polami filtrów pod spodem.
 *
 * Nagłówek ma stałą wysokość, a licznik stoi przy prawej krawędzi, więc
 * pojawianie się „Wyczyść”, ładowanie wyników czy zmiana liczby nie
 * przesuwają niczego w pasku.
 */
export function FilterBar({
  children,
  resultCount,
  hasActiveFilters,
  onReset,
}: FilterBarProps) {
  const { locale } = useLocale();
  const t = copy(locale, {
    pl: {
      title: "Filtry",
      active: "aktywne",
      clear: "Wyczyść",
      results: "wyników",
    },
    en: {
      title: "Filters",
      active: "active",
      clear: "Clear",
      results: "results",
    },
  });
  // Nagłówek rezerwuje miejsce także podczas ładowania (licznik = undefined).
  const hasHeader = Boolean(onReset) || resultCount !== undefined;
  const showClear = Boolean(hasActiveFilters && onReset);

  return (
    <div className="overflow-hidden rounded-agency border border-primary/10 bg-background shadow-sm">
      {hasHeader ? (
        <div className="flex h-11 items-center justify-between gap-3 border-b border-primary/8 bg-primary/[0.03] px-4">
          <div className="flex items-center gap-2 text-sm font-medium text-foreground/75">
            <Filter
              size={15}
              strokeWidth={1.75}
              aria-hidden
              className="text-primary"
            />
            {t.title}
            <AnimatePresence initial={false}>
              {hasActiveFilters ? (
                <motion.span
                  key="active"
                  initial={{ opacity: 0, scale: 0.7 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.7 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="rounded-full bg-accent/30 px-2 py-0.5 text-[11px] font-semibold text-primary"
                >
                  {t.active}
                </motion.span>
              ) : null}
            </AnimatePresence>
          </div>

          <div className="flex items-center gap-3 text-xs text-foreground/55">
            <AnimatePresence initial={false}>
              {showClear ? (
                <motion.button
                  key="clear"
                  type="button"
                  onClick={onReset}
                  initial={{ opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 8 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-primary/15 bg-background px-2.5 py-1 font-medium text-primary transition-colors hover:border-primary/35 hover:bg-primary/5"
                >
                  <RotateCcw size={12} strokeWidth={2} aria-hidden />
                  {t.clear}
                </motion.button>
              ) : null}
            </AnimatePresence>

            <span className="flex min-w-[5.5rem] items-center justify-end gap-1 whitespace-nowrap">
              {resultCount === undefined ? (
                <span
                  aria-hidden
                  className="inline-block h-3.5 w-8 animate-pulse rounded bg-primary/10"
                />
              ) : (
                <motion.strong
                  key={resultCount}
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="text-sm font-semibold tabular-nums text-foreground/80"
                >
                  {resultCount}
                </motion.strong>
              )}
              {t.results}
            </span>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-end gap-x-6 gap-y-4 p-4">
        {children}
      </div>
    </div>
  );
}

type SearchFieldProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
};

export function SearchField({
  value,
  onChange,
  placeholder,
}: SearchFieldProps) {
  const { locale } = useLocale();
  const searchLabel = copy(locale, { pl: "Szukaj", en: "Search" });
  return (
    <label className="min-w-[14rem] flex-1">
      <span className={filterLabelClass}>{searchLabel}</span>
      <span className="relative mt-1 block">
        <Search
          size={15}
          strokeWidth={1.75}
          aria-hidden
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-foreground/35"
        />
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={`${inputClass} mt-0! pl-9`}
        />
      </span>
    </label>
  );
}

type FilterSelectProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  /** Tekst pierwszej opcji (brak filtra). */
  allLabel?: string;
};

export function FilterSelect({
  label,
  value,
  onChange,
  options,
  allLabel,
}: FilterSelectProps) {
  const { locale } = useLocale();
  const resolvedAll = allLabel ?? copy(locale, { pl: "Wszystkie", en: "All" });
  return (
    <label className="block w-full shrink-0 sm:w-44">
      <span className={filterLabelClass}>{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
      >
        <option value="">{resolvedAll}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

type SegmentedOption<T extends string> = {
  value: T;
  label: string;
  icon?: LucideIcon;
};

type SegmentedControlProps<T extends string> = {
  value: T;
  onChange: (value: T) => void;
  options: SegmentedOption<T>[];
  ariaLabel: string;
};

/** Przełącznik widoku / szybki filtr: kilka przycisków obok siebie, jeden aktywny. */
export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
}: SegmentedControlProps<T>) {
  // Unikalne id: kilka przełączników na stronie nie może dzielić jednego „pilla”.
  const pillId = useId();
  return (
    <LayoutGroup id={pillId}>
      <div
        role="group"
        aria-label={ariaLabel}
        className="inline-flex flex-wrap rounded-agency border border-primary/15 bg-background p-0.5"
      >
        {options.map(({ value: optionValue, label, icon: Icon }) => {
          const active = optionValue === value;
          return (
            <button
              key={optionValue}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(optionValue)}
              className={[
                "relative inline-flex min-h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors",
                active
                  ? "text-background"
                  : "text-foreground/65 hover:bg-primary/5 hover:text-primary",
              ].join(" ")}
            >
              {active ? (
                <motion.span
                  layoutId="segmented-pill"
                  aria-hidden
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-md bg-primary shadow-sm"
                />
              ) : null}
              <span className="relative z-10 inline-flex items-center gap-1.5">
                {Icon ? (
                  <Icon size={14} strokeWidth={1.75} aria-hidden />
                ) : null}
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}

/** Etykieta nad grupą filtrów (przełącznik, chipy) w tym samym stylu co pola. */
export function FilterGroup({
  label,
  children,
  className = "",
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={className}>
      <span className={filterLabelClass}>{label}</span>
      <div className="mt-1">{children}</div>
    </div>
  );
}

type FilterChipOption = {
  value: string;
  label: string;
  /** Klasa koloru kropki przed etykietą, np. "bg-emerald-500". */
  dotClass?: string;
  /** Gdy podane, zamiast kropki pokazuje awatar z inicjałami. */
  avatarName?: string;
};

type FilterChipsProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: FilterChipOption[];
  /** Tekst chipa „bez filtra”. */
  allLabel?: string;
  /** Pokazuje szkielet zamiast chipów (opcje jeszcze się ładują). */
  loading?: boolean;
  className?: string;
};

/**
 * Filtr jednokrotnego wyboru jako chipy: wszystkie wartości widać od razu,
 * a aktywna „tabletka” przesuwa się płynnie między nimi. Ponowne kliknięcie
 * aktywnego chipa wraca do „Wszystkie”.
 */
export function FilterChips({
  label,
  value,
  onChange,
  options,
  allLabel,
  loading = false,
  className,
}: FilterChipsProps) {
  const { locale } = useLocale();
  const pillId = useId();
  const all = allLabel ?? copy(locale, { pl: "Wszystkie", en: "All" });
  const items: FilterChipOption[] = [{ value: "", label: all }, ...options];

  return (
    <FilterGroup label={label} className={className}>
      <LayoutGroup id={pillId}>
        <div className="flex min-h-8 flex-wrap items-center gap-1.5">
          {items.map((item) => {
            const active = item.value === value;
            return (
              <motion.button
                key={item.value || "__all"}
                type="button"
                aria-pressed={active}
                onClick={() => onChange(active ? "" : item.value)}
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className={[
                  "relative inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
                  active
                    ? "border-transparent text-background"
                    : "border-primary/15 text-foreground/70 hover:border-primary/30 hover:bg-primary/5 hover:text-primary",
                ].join(" ")}
              >
                {active ? (
                  <motion.span
                    layoutId="chip-pill"
                    aria-hidden
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-full bg-primary shadow-sm"
                  />
                ) : null}
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  {item.avatarName ? (
                    <Avatar name={item.avatarName} size="sm" />
                  ) : item.dotClass ? (
                    <span
                      aria-hidden
                      className={`h-2 w-2 rounded-full ${item.dotClass}`}
                    />
                  ) : null}
                  {item.label}
                </span>
              </motion.button>
            );
          })}
          {loading ? (
            <>
              <span
                aria-hidden
                className="h-8 w-20 animate-pulse rounded-full bg-primary/8"
              />
              <span
                aria-hidden
                className="h-8 w-24 animate-pulse rounded-full bg-primary/8"
              />
            </>
          ) : null}
        </div>
      </LayoutGroup>
    </FilterGroup>
  );
}
