/**
 * Zgody na cookies (opt-in): niezbędne działają zawsze, analityczne i marketingowe
 * tylko po zgodzie. Wybór trzymamy w localStorage; kod, który w przyszłości
 * uruchomi analitykę lub marketing, MUSI sprawdzić `hasConsent(...)` i reagować
 * na `onConsentChange(...)` (wycofanie zgody ma wyłączyć narzędzie).
 */
"use client";

import { useSyncExternalStore } from "react";

export type ConsentCategory = "analytics" | "marketing";

export type ConsentState = {
  analytics: boolean;
  marketing: boolean;
  /** Kiedy użytkownik dokonał wyboru (ISO). */
  at: string;
};

const KEY = "cookie_consent_v1";
const EVENT = "cookie-consent-change";
const OPEN_EVENT = "cookie-settings-open";

function parse(raw: string | null): ConsentState | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<ConsentState>;
    if (typeof v.analytics !== "boolean" || typeof v.marketing !== "boolean") {
      return null;
    }
    return { analytics: v.analytics, marketing: v.marketing, at: String(v.at ?? "") };
  } catch {
    return null;
  }
}

function raw(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** Aktualna zgoda albo null, gdy użytkownik jeszcze nie wybrał. */
export function readConsent(): ConsentState | null {
  return parse(raw());
}

export function hasConsent(category: ConsentCategory): boolean {
  return readConsent()?.[category] === true;
}

export function saveConsent(choice: Pick<ConsentState, ConsentCategory>) {
  const state: ConsentState = { ...choice, at: new Date().toISOString() };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* tryb prywatny: wybór obowiązuje do końca wizyty tylko w pamięci strony */
  }
  if (!choice.analytics) {
    // Brak zgody analitycznej: usuwamy dane, które zapisaliśmy wcześniej.
    document.cookie = "proppy_vid=; path=/; max-age=0; SameSite=Lax";
    try {
      localStorage.removeItem("proppy_recent");
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new Event("proppy-lists-change"));
  }
  window.dispatchEvent(new Event(EVENT));
}

export function onConsentChange(cb: (state: ConsentState | null) => void) {
  const handler = () => cb(readConsent());
  window.addEventListener(EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

function subscribe(cb: () => void) {
  return onConsentChange(cb);
}

/** Surowy zapis jako snapshot (string jest stabilny między odczytami). */
export function useStoredConsent(): { ready: boolean; consent: ConsentState | null } {
  const value = useSyncExternalStore(
    subscribe,
    () => raw() ?? "",
    () => "__ssr__",
  );
  if (value === "__ssr__") return { ready: false, consent: null };
  return { ready: true, consent: parse(value || null) };
}

/** Otwiera okno ustawień cookies (np. z linku w polityce). */
export function openCookieSettings() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export function onOpenCookieSettings(cb: () => void) {
  window.addEventListener(OPEN_EVENT, cb);
  return () => window.removeEventListener(OPEN_EVENT, cb);
}
