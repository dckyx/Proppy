/** Wczytywanie danych na ekranach CRM: stan ładowania i błąd pokazany w toaście */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "@/components/crm/ui";

type Options<T> = {
  initial: T;
  errorMessage?: string;
  debounceMs?: number;
  resetOnError?: boolean;
  silent?: boolean;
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
    // deps podaje ten, kto woła hooka, bo to one decydują o ponownym wczytaniu
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);

  return { data, loading, reload, setData };
}
