/**
 * Pole wyboru z wyszukiwaniem — zamiast długiej listy rozwijanej.
 *
 * Wpisujesz fragment nazwy, po chwili pojawiają się podpowiedzi (z API albo
 * z lokalnej listy — patrz `searchLocal`). Wybrana pozycja wyświetla się jako
 * „chip”, który można wyczyścić krzyżykiem.
 * Obsługa klawiaturą: strzałki, Enter (wybór), Escape (zamknięcie).
 */
"use client";

import {
  Fragment,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { Loader2, Search, X } from "@/components/crm/icons";
import { inputClass, labelTextClass } from "@/components/crm/ui/form";
import { copy, useLocale } from "@/lib/i18n";

export type SearchPickerProps<T> = {
  value: T | null;
  onChange: (item: T | null) => void;
  /** Zwraca podpowiedzi dla wpisanego tekstu (pusty tekst = pierwsze pozycje). */
  search: (query: string) => Promise<T[]>;
  getKey: (item: T) => string | number;
  getLabel: (item: T) => string;
  /** Druga linia pod nazwą (np. e-mail, miasto, cena). */
  getDescription?: (item: T) => ReactNode;
  /** Element przed nazwą (awatar, miniatura). */
  renderLeading?: (item: T) => ReactNode;
  label?: string;
  placeholder?: string;
  hint?: string;
  error?: string | null;
  emptyText?: (query: string) => string;
  failedText?: string;
  /** Zmiana wartości wymusza nowe wyszukiwanie (np. inny filtr roli). */
  searchKey?: string | number;
  limit?: number;
  clearable?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  className?: string;
  /** Dodatkowa akcja na dole listy (np. „Dodaj nowego”). */
  footer?: (close: () => void) => ReactNode;
};

const DEBOUNCE_MS = 200;

/** Wyszukiwanie po lokalnej liście — dla małych, już pobranych zbiorów. */
export function searchLocal<T>(items: T[], getText: (item: T) => string) {
  return async (query: string) => {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    return items.filter((item) => {
      const text = normalize(getText(item));
      return words.every((w) => text.includes(w));
    });
  };
}

function normalize(text: string) {
  return text
    .toLocaleLowerCase("pl")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/ł/g, "l");
}

/** Podświetla fragmenty tekstu zgodne z wpisanymi słowami. */
export function Highlight({ text, query }: { text: string; query: string }) {
  const words = query.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return <>{text}</>;

  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const parts = text.split(new RegExp(`(${escaped.join("|")})`, "gi"));
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <mark key={i} className="rounded-sm bg-accent/35 px-0.5 text-inherit">
            {part}
          </mark>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}

export function SearchPicker<T>({
  value,
  onChange,
  search,
  getKey,
  getLabel,
  getDescription,
  renderLeading,
  label,
  placeholder,
  hint,
  error,
  emptyText,
  failedText,
  searchKey,
  limit = 8,
  clearable = true,
  disabled = false,
  autoFocus,
  className = "",
  footer,
}: SearchPickerProps<T>) {
  const { locale } = useLocale();
  const t = copy(locale, {
    pl: {
      placeholder: "Zacznij pisać, aby wyszukać…",
      empty: "Brak pozycji do wyświetlenia.",
      emptyQuery: (q: string) => `Nic nie pasuje do „${q}”.`,
      failed: "Nie udało się pobrać listy.",
      clear: "Wyczyść wybór:",
    },
    en: {
      placeholder: "Start typing to search…",
      empty: "Nothing to show.",
      emptyQuery: (q: string) => `Nothing matches “${q}”.`,
      failed: "Could not load the list.",
      clear: "Clear selection:",
    },
  });
  const resolvedPlaceholder = placeholder ?? t.placeholder;
  const resolvedFailed = failedText ?? t.failed;
  const resolvedEmpty =
    emptyText ?? ((q: string) => (q ? t.emptyQuery(q) : t.empty));
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const requestId = useRef(0);
  const anchorRef = useRef<HTMLSpanElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  // Lista jest renderowana w <body> z pozycją fixed, żeby nie chowała się pod kolejnymi sekcjami.
  const [pos, setPos] = useState<{
    left: number;
    width: number;
    top?: number;
    bottom?: number;
    maxHeight: number;
  } | null>(null);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<T[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [failed, setFailed] = useState(false);

  const runSearch = useEffectEvent(async (text: string) => {
    const current = ++requestId.current;
    setLoading(true);
    setFailed(false);
    try {
      const items = await search(text);
      if (current !== requestId.current) return;
      setResults(items.slice(0, limit));
      setActiveIndex(-1);
    } catch {
      if (current !== requestId.current) return;
      setResults([]);
      setFailed(true);
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  });

  // Z opóźnieniem, żeby nie wysyłać żądania po każdej literze.
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(
      () => void runSearch(query.trim()),
      DEBOUNCE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [query, open, searchKey]);

  useLayoutEffect(() => {
    if (!open) return;
    function place() {
      const el = anchorRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const below = window.innerHeight - r.bottom - 12;
      const above = r.top - 12;
      // Otwieraj w górę tylko gdy poniżej brakuje miejsca, a powyżej jest go więcej.
      const up = below < 220 && above > below;
      const room = up ? above : below;
      setPos({
        left: r.left,
        width: r.width,
        maxHeight: Math.max(160, Math.min(360, room)),
        ...(up
          ? { bottom: window.innerHeight - r.top + 4 }
          : { top: r.bottom + 4 }),
      });
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onOutsideClick(e: MouseEvent) {
      const t = e.target as Node;
      if (rootRef.current?.contains(t) || popupRef.current?.contains(t)) return;
      setOpen(false);
    }
    document.addEventListener("mousedown", onOutsideClick);
    return () => document.removeEventListener("mousedown", onOutsideClick);
  }, [open]);

  const close = () => setOpen(false);

  function choose(item: T) {
    onChange(item);
    setQuery("");
    setOpen(false);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      setOpen(false);
      return;
    }
    if (results.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActiveIndex((i) => (i + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (i <= 0 ? results.length - 1 : i - 1));
    } else if (e.key === "Enter" && activeIndex >= 0) {
      e.preventDefault();
      choose(results[activeIndex]);
    }
  }

  const message = error ? (
    <span role="alert" className="mt-1 block text-xs text-red-600">
      {error}
    </span>
  ) : hint ? (
    <span className="mt-1 block text-xs text-foreground/45">{hint}</span>
  ) : null;

  if (value) {
    const name = getLabel(value);
    const description = getDescription?.(value);
    return (
      <div className={className}>
        {label ? <span className={labelTextClass}>{label}</span> : null}
        <div
          className={[
            "animate-fade-in mt-1 flex min-h-10 items-center gap-3 rounded-md border bg-primary/[0.04] px-3 py-1.5",
            error ? "border-red-400" : "border-primary/25",
            disabled ? "opacity-60" : "",
          ].join(" ")}
        >
          {renderLeading?.(value)}
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-sm font-medium text-foreground">
              {name}
            </p>
            {description ? (
              <p className="truncate text-xs text-foreground/50">
                {description}
              </p>
            ) : null}
          </div>
          {clearable && !disabled ? (
            <button
              type="button"
              onClick={() => onChange(null)}
              aria-label={`${t.clear} ${name}`}
              className="rounded-md p-1 text-foreground/45 transition hover:bg-foreground/8 hover:text-foreground"
            >
              <X size={15} strokeWidth={1.75} aria-hidden />
            </button>
          ) : null}
        </div>
        {message}
      </div>
    );
  }

  const trimmed = query.trim();

  return (
    <div ref={rootRef} className={["relative", className].join(" ")}>
      <label className="block">
        {label ? <span className={labelTextClass}>{label}</span> : null}
        <span ref={anchorRef} className="relative mt-1 block">
          <Search
            size={15}
            strokeWidth={1.75}
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-foreground/35"
          />
          <input
            value={query}
            disabled={disabled}
            autoFocus={autoFocus}
            autoComplete="off"
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-invalid={Boolean(error)}
            placeholder={resolvedPlaceholder}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            className={[
              inputClass,
              "mt-0! pl-9 pr-9",
              error ? "border-red-400" : "",
            ].join(" ")}
          />
          {loading ? (
            <Loader2
              size={15}
              strokeWidth={1.75}
              aria-hidden
              className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-foreground/40"
            />
          ) : null}
        </span>
      </label>
      {message}

      {typeof document !== "undefined"
        ? createPortal(
            <AnimatePresence>
              {open && pos ? (
                <motion.div
                  key="options"
                  initial={{ opacity: 0, y: -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.98 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  ref={popupRef}
                  style={{
                    transformOrigin: "top",
                    position: "fixed",
                    left: pos?.left,
                    width: pos?.width,
                    top: pos?.top,
                    bottom: pos?.bottom,
                  }}
                  className="z-[300] overflow-hidden rounded-md border border-primary/15 bg-background shadow-lg"
                >
                  <ul
                    id={listId}
                    role="listbox"
                    style={{ maxHeight: pos?.maxHeight ?? 288 }}
                    className="overflow-auto py-1"
                  >
                    {results.length === 0 && !loading ? (
                      <li className="px-3 py-3 text-xs text-foreground/50">
                        {failed ? resolvedFailed : resolvedEmpty(trimmed)}
                      </li>
                    ) : null}

                    {results.map((item, index) => {
                      const description = getDescription?.(item);
                      return (
                        <li
                          key={getKey(item)}
                          role="option"
                          aria-selected={index === activeIndex}
                        >
                          <button
                            type="button"
                            onMouseEnter={() => setActiveIndex(index)}
                            onClick={() => choose(item)}
                            className={[
                              "flex w-full items-center gap-3 px-3 py-2 text-left transition",
                              index === activeIndex
                                ? "bg-primary/10"
                                : "hover:bg-primary/5",
                            ].join(" ")}
                          >
                            {renderLeading?.(item)}
                            <span className="min-w-0 flex-1 leading-tight">
                              <span className="block truncate text-sm font-medium text-foreground">
                                <Highlight
                                  text={getLabel(item)}
                                  query={trimmed}
                                />
                              </span>
                              {description ? (
                                <span className="block truncate text-xs text-foreground/50">
                                  {description}
                                </span>
                              ) : null}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  {footer ? (
                    <div className="border-t border-primary/10 bg-primary/[0.02] px-2 py-1.5">
                      {footer(close)}
                    </div>
                  ) : null}
                </motion.div>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </div>
  );
}
