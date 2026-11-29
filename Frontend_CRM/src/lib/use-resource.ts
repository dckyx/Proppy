/**
 * Wczytywanie danych na ekranach CRM: stan ładowania, błąd z toastem,
 * ponowne wczytanie po zmianie zależności i ręczne `reload()`.
 *
 *   const { data: rows, loading, setData } = useResource(
 *     () => listContracts({ status }).then((r) => r.results),
 *     [status],
 *     { initial: [], errorMessage: "Nie udało się pobrać umów." },
 *   );
 *
 * Odpowiedź z przestarzałego żądania (zmieniły się filtry) jest ignorowana.
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "@/components/crm/ui";

type Options<T> = {
  /** Wartość do czasu pierwszej odpowiedzi (np. pusta lista). */
  initial: T;
  errorMessage?: string;
  /** Opóźnienie przed wczytaniem po zmianie zależności (pole wyszukiwania). */
  debounceMs?: number;
  /** Po błędzie wraca do `initial` zamiast zostawiać poprzednie dane. */
  resetOnError?: boolean;
  /** Bez toasta z błędem (dane pomocnicze, których brak nie blokuje ekranu). */
  silent?: boolean;
  /** false = nie wczytuj (np. zakładka, której jeszcze nie otwarto). */
  enabled?: boolean;
};

export function useResource<T>(
  fetcher: () => Promise<T>,
  deps: readonly unknown[],
  options: Options<T>,
) {
  const { error } = useToast();
  const [data, setData] = useState<T>(options.initial);
  const [loading, setLoading] = useState(true);
  const fetcherRef = useRef(fetcher);
  const optionsRef = useRef(options);
  const errorRef = useRef(error);
  const seq = useRef(0);
  useEffect(() => {
    fetcherRef.current = fetcher;
    optionsRef.current = options;
    errorRef.current = error;
  });

  const reload = useCallback(async () => {
    const run = ++seq.current;
    setLoading(true);
    try {
      const result = await fetcherRef.current();
      if (run === seq.current) setData(result);
    } catch (e) {
      if (run === seq.current) {
        const { errorMessage, resetOnError, initial, silent } =
          optionsRef.current;
        if (!silent) {
          errorRef.current(
            "Błąd",
            e instanceof Error && e.message
              ? e.message
              : (errorMessage ?? "Nie udało się pobrać danych."),
          );
        }
        if (resetOnError) setData(initial);
      }
    } finally {
      if (run === seq.current) setLoading(false);
    }
  }, []);

  const enabled = options.enabled ?? true;
  useEffect(() => {
    if (!enabled) return;
    const wait = optionsRef.current.debounceMs ?? 0;
    const timer = window.setTimeout(() => void reload(), wait);
    return () => window.clearTimeout(timer);
    // deps podaje wywołujący: to one decydują o ponownym wczytaniu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);

  return { data, loading, reload, setData };
}
