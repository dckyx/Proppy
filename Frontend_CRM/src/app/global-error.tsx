"use client";

import { useState } from "react";
import { copy, DEFAULT_LOCALE } from "@/lib/i18n";
import { LOCALE_COOKIE, parseLocale, type Locale } from "@/lib/i18n/types";

type GlobalErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

function readCookieLocale(): Locale {
  if (typeof document === "undefined") return DEFAULT_LOCALE;
  const match = document.cookie.match(new RegExp(`${LOCALE_COOKIE}=([^;]+)`));
  return parseLocale(match?.[1]);
}

/** Awaria root layout — własny html/body (bez LocaleProvider). */
export default function GlobalError({ error, reset }: GlobalErrorProps) {
  const [locale] = useState(readCookieLocale);
  const t = copy(locale, {
    pl: {
      title: "Błąd aplikacji",
      fallback: "Nieoczekiwany błąd.",
      refresh: "Odśwież",
    },
    en: {
      title: "Application error",
      fallback: "Unexpected error.",
      refresh: "Refresh",
    },
  });

  return (
    <html lang={locale}>
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          padding: "3rem 1.5rem",
          textAlign: "center",
        }}
      >
        <h1>{t.title}</h1>
        <p role="alert">{error.message || t.fallback}</p>
        <button type="button" onClick={reset}>
          {t.refresh}
        </button>
      </body>
    </html>
  );
}
