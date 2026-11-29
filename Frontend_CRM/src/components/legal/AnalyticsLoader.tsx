/**
 * Ładuje Microsoft Clarity (mapy ciepła, nagrania) WYŁĄCZNIE po zgodzie na cookies
 * analityczne. Wycofanie zgody czyści ciasteczka Clarity i przeładowuje stronę,
 * żeby skrypt przestał działać. Bez NEXT_PUBLIC_CLARITY_ID nic nie robi.
 * Osadzamy go tylko na stronie głównej platformy, nigdy w panelach CRM/admina.
 */
"use client";

import { useEffect } from "react";
import { useStoredConsent } from "@/lib/privacy/cookie-consent";

const CLARITY_ID = process.env.NEXT_PUBLIC_CLARITY_ID ?? "";
const COOKIES = ["_clck", "_clsk", "CLID", "ANONCHK", "MR", "MUID", "SM"];

function clearClarityCookies() {
  const host = location.hostname;
  const domains = ["", host, `.${host}`, `.${host.split(".").slice(-2).join(".")}`];
  for (const name of COOKIES) {
    for (const d of domains) {
      document.cookie = `${name}=; path=/; max-age=0${d ? `; domain=${d}` : ""}`;
    }
  }
}

export function AnalyticsLoader() {
  const { ready, consent } = useStoredConsent();
  const allowed = ready && consent?.analytics === true;

  useEffect(() => {
    if (!CLARITY_ID || !ready) return;
    if (allowed) {
      if (document.getElementById("clarity-script")) return;
      const w = window as unknown as { clarity?: unknown };
      if (!w.clarity) {
        const q: unknown[] = [];
        const fn = (...args: unknown[]) => q.push(args);
        (fn as unknown as { q: unknown[] }).q = q;
        w.clarity = fn;
      }
      const s = document.createElement("script");
      s.id = "clarity-script";
      s.async = true;
      s.src = `https://www.clarity.ms/tag/${encodeURIComponent(CLARITY_ID)}`;
      document.head.appendChild(s);
      return;
    }
    if (document.getElementById("clarity-script")) {
      // Zgoda cofnięta po załadowaniu skryptu: sprzątamy i przeładowujemy.
      clearClarityCookies();
      location.reload();
    } else {
      clearClarityCookies();
    }
  }, [ready, allowed]);

  return null;
}
