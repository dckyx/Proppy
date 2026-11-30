/** Ulubione i ostatnio oglądane oferty: tylko w przeglądarce (localStorage) */
"use client";

import { useSyncExternalStore } from "react";

const FAV_KEY = "proppy_favorites";
const RECENT_KEY = "proppy_recent";
const EVENT = "proppy-lists-change";
const MAX_FAVS = 50;
const MAX_RECENT = 8;

function read(key: string): number[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => Number.isInteger(x)) : [];
  } catch {
    return [];
  }
}

function write(key: string, ids: number[]) {
  try {
    localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    /* pełna pamięć albo tryb prywatny, więc pomijamy */
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

/** Surowy zapis jako stan do odczytu (tekst jest stały między odczytami) */
function useList(key: string): number[] {
  const raw = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(key) ?? "[]",
    () => "[]",
  );
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export const useFavorites = () => useList(FAV_KEY);
export const useRecent = () => useList(RECENT_KEY);

export function toggleFavorite(id: number) {
  const list = read(FAV_KEY);
  write(
    FAV_KEY,
    list.includes(id) ? list.filter((x) => x !== id) : [id, ...list].slice(0, MAX_FAVS),
  );
}

export function recordRecent(id: number) {
  const list = read(RECENT_KEY);
  if (list[0] === id) return;
  write(RECENT_KEY, [id, ...list.filter((x) => x !== id)].slice(0, MAX_RECENT));
}

export function clearRecent() {
  try {
    localStorage.removeItem(RECENT_KEY);
  } catch {
    /* pomijamy */
  }
  window.dispatchEvent(new Event(EVENT));
}
