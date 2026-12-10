/** Ładuje Microsoft Clarity (mapy ciepła, nagrania) tylko po zgodzie na cookies analityczne */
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
      // kolejka komend jak w oficjalnym snippecie Clarity (do q trafia obiekt arguments)
      const w = window as unknown as {
        clarity?: { (...a: unknown[]): void; q?: IArguments[] };
      };
      if (!w.clarity) {
        w.clarity = function () {
          // eslint-disable-next-line prefer-rest-params
          (w.clarity!.q = w.clarity!.q || []).push(arguments);
        };
      }
      const s = document.createElement("script");
      s.id = "clarity-script";
      s.async = true;
      s.src = `https://www.clarity.ms/tag/${encodeURIComponent(CLARITY_ID)}`;
      document.head.appendChild(s);
      return;
    }
    if (document.getElementById("clarity-script")) {
      // zgoda cofnięta po wczytaniu skryptu, więc sprzątamy i przeładowujemy stronę
      clearClarityCookies();
      location.reload();
    } else {
      clearClarityCookies();
    }
  }, [ready, allowed]);

  return null;
}
