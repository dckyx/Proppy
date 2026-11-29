/** Wspólny stan panelu: lista biur, ustawienia i obsługa błędów (wygasła sesja = powrót do logowania). */
"use client";

import { createContext, useContext } from "react";
import type { Agency, PlatformSettings } from "@/lib/platform/platform-admin";

export type AdminCtx = {
  agencies: Agency[] | null;
  settings: PlatformSettings | null;
  setSettings: (next: PlatformSettings) => void;
  /** Liczba nieobsłużonych zapytań z formularza kontaktowego. */
  inquiryCount: number;
  setInquiryCount: (n: number) => void;
  reload: () => Promise<void>;
  upsert: (agency: Agency) => void;
  /** Błąd operacji: 403 = sesja wygasła (logowanie), reszta jako powiadomienie. */
  fail: (error: unknown) => void;
};

export const AdminContext = createContext<AdminCtx | null>(null);

export function useAdmin(): AdminCtx {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error("useAdmin poza PlatformConsole");
  return ctx;
}
