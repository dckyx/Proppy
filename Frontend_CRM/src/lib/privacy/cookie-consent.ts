/** Zgody na cookies: niezbędne działają zawsze, a analityczne tylko po zgodzie */
"use client";

import { useSyncExternalStore } from "react";

export type ConsentCategory = "analytics" | "marketing";

export type ConsentState = {
  analytics: boolean;
  marketing: boolean;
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

/** Aktualna zgoda albo null, gdy użytkownik jeszcze nie wybrał */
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
    /* tryb prywatny: wybór obowiązuje do końca wizyty, tylko w pamięci strony */
  }
  if (!choice.analytics) {
    // brak zgody na analitykę, więc usuwamy dane, które zapisaliśmy wcześniej
    document.cookie = "proppy_vid=; path=/; max-age=0; SameSite=Lax";
    try {
      localStorage.removeItem("proppy_recent");
    } catch {
      /* pomijamy */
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

/** Surowy zapis jako stan do odczytu (tekst jest stały między odczytami) */
export function useStoredConsent(): { ready: boolean; consent: ConsentState | null } {
  const value = useSyncExternalStore(
    subscribe,
    () => raw() ?? "",
    () => "__ssr__",
  );
  if (value === "__ssr__") return { ready: false, consent: null };
  return { ready: true, consent: parse(value || null) };
}

/** Otwiera okno ustawień cookies */
export function openCookieSettings() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export function onOpenCookieSettings(cb: () => void) {
  window.addEventListener(OPEN_EVENT, cb);
  return () => window.removeEventListener(OPEN_EVENT, cb);
}
