/**
 * Baner zgód na cookies (strona główna platformy i strony biur).
 * Opt-in: „Zezwól na wszystkie”, „Odrzuć wszystkie” (równorzędne) i „Spersonalizuj”.
 * Niezbędne cookies działają zawsze. Po wyborze zostaje mała ikona,
 * z której zgodę można w każdej chwili zmienić lub wycofać.
 */
"use client";

import { Switch } from "@/components/ui/Switch";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Cookie } from "lucide-react";
import {
  onOpenCookieSettings,
  saveConsent,
  useStoredConsent,
} from "@/lib/privacy/cookie-consent";
import { copy, useLocale } from "@/lib/i18n";

export function CookieNotice({
  policyHref,
  variant = "site",
}: {
  policyHref: string;
  variant?: "site" | "saas";
}) {
  const { locale } = useLocale();
  const { ready, consent } = useStoredConsent();
  const [dialog, setDialog] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  const t = copy(locale, {
    pl: {
      title: "Szanujemy Twoją prywatność",
      text: "Niezbędne pliki cookies działają zawsze, bo bez nich strona nie funkcjonuje. Analityczne i marketingowe uruchomimy tylko za Twoją zgodą. Obecnie z żadnych takich nie korzystamy, ale w przyszłości możemy zacząć. Wybór zmienisz w każdej chwili.",
      more: "Polityka cookies",
      all: "Zezwól na wszystkie",
      none: "Odrzuć wszystkie",
      custom: "Spersonalizuj",
      save: "Zapisz wybór",
      settings: "Ustawienia cookies",
      close: "Zamknij",
      dialogTitle: "Ustawienia cookies",
      necessary: "Niezbędne",
      necessaryText: "Język, logowanie, zabezpieczenie formularzy, zapamiętanie Twoich wyborów. Zawsze włączone, zgoda nie jest wymagana.",
      analyticsName: "Analityczne",
      analyticsText: "Statystyki odwiedzin, dzięki którym poprawiamy stronę. Obecnie nieużywane. Wybór dotyczy przyszłych narzędzi.",
      marketingName: "Marketingowe",
      marketingText: "Personalizacja treści i reklam. Obecnie nieużywane. Wybór dotyczy przyszłych narzędzi.",
      always: "Zawsze włączone",
    },
    en: {
      title: "We respect your privacy",
      text: "Strictly necessary cookies always run because the site does not work without them. Analytics and marketing cookies only run with your consent. We do not use any today, but we may in the future. You can change your choice at any time.",
      more: "Cookie policy",
      all: "Allow all",
      none: "Reject all",
      custom: "Customise",
      save: "Save choice",
      settings: "Cookie settings",
      close: "Close",
      dialogTitle: "Cookie settings",
      necessary: "Necessary",
      necessaryText: "Language, sign-in, form protection, remembering your choices. Always on, no consent required.",
      analyticsName: "Analytics",
      analyticsText: "Visit statistics that help us improve the site. Not used today. Your choice applies to future tools.",
      marketingName: "Marketing",
      marketingText: "Content and ad personalisation. Not used today. Your choice applies to future tools.",
      always: "Always on",
    },
  });

  // Okno ustawień można otworzyć z polityki; zapamiętane wybory trafiają do przełączników.
  useEffect(
    () =>
      onOpenCookieSettings(() => {
        setDialog(true);
      }),
    [],
  );
  useEffect(() => {
    if (dialog) {
      setAnalytics(consent?.analytics ?? false);
      setMarketing(consent?.marketing ?? false);
      dialogRef.current?.focus();
    }
  }, [dialog, consent]);
  useEffect(() => {
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDialog(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dialog]);

  if (!ready) return null;

  const saas = variant === "saas";
  const panel = saas
    ? "border-stone-200 bg-white text-stone-700 dark:border-[#2c3e5c] dark:bg-[#131f35] dark:text-stone-200"
    : "border-primary/15 bg-background text-foreground";
  const primaryBtn = saas
    ? "bg-[#1e3a5f] text-white hover:bg-[#16304f] dark:bg-[#9ec5e8] dark:text-[#0b1322] dark:hover:bg-white"
    : "bg-primary text-background hover:opacity-90";
  // „Odrzuć” ma tę samą wagę wizualną co „Zezwól”: zgoda nie może być łatwiejsza niż odmowa.
  const outlineBtn = saas
    ? "border border-[#1e3a5f] text-[#1e3a5f] hover:bg-[#1e3a5f]/5 dark:border-stone-400 dark:text-stone-100 dark:hover:bg-white/10"
    : "border border-primary text-primary hover:bg-primary/5";
  const linkBtn = "underline underline-offset-2 hover:opacity-80";

  function choose(a: boolean, m: boolean) {
    saveConsent({ analytics: a, marketing: m });
    setDialog(false);
  }

  const rows = [
    { key: "necessary", name: t.necessary, text: t.necessaryText, on: true, locked: true },
    { key: "analytics", name: t.analyticsName, text: t.analyticsText, on: analytics, set: setAnalytics },
    { key: "marketing", name: t.marketingName, text: t.marketingText, on: marketing, set: setMarketing },
  ] as const;

  return (
    <>
      {!consent ? (
        <div
          role="region"
          aria-label={t.title}
          className="fixed inset-x-3 bottom-3 z-[60] mx-auto max-w-4xl"
        >
          <div className={`rounded-xl border p-5 text-sm shadow-xl ${panel}`}>
            <p className="font-semibold">{t.title}</p>
            <p className="mt-1.5 leading-snug opacity-90">
              {t.text}{" "}
              <Link href={policyHref} className="font-medium underline underline-offset-2">
                {t.more}
              </Link>
            </p>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
              <button type="button" onClick={() => setDialog(true)} className={`px-3 py-2 text-sm font-medium ${linkBtn}`}>
                {t.custom}
              </button>
              <button type="button" onClick={() => choose(false, false)} className={`rounded-lg px-4 py-2 text-sm font-medium ${outlineBtn}`}>
                {t.none}
              </button>
              <button type="button" onClick={() => choose(true, true)} className={`rounded-lg px-4 py-2 text-sm font-medium ${primaryBtn}`}>
                {t.all}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setDialog(true)}
          aria-label={t.settings}
          title={t.settings}
          className={`fixed bottom-3 left-3 z-[55] flex h-10 w-10 items-center justify-center rounded-full border shadow-md transition hover:scale-105 motion-reduce:transition-none motion-reduce:hover:scale-100 ${panel}`}
        >
          <Cookie size={18} strokeWidth={1.75} aria-hidden />
        </button>
      )}

      {dialog ? (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4"
          onClick={() => setDialog(false)}
        >
          <div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={t.dialogTitle}
            onClick={(e) => e.stopPropagation()}
            className={`max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-xl border p-5 text-sm shadow-2xl outline-none ${panel}`}
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-base font-semibold">{t.dialogTitle}</h2>
              <button type="button" onClick={() => setDialog(false)} aria-label={t.close} className="rounded p-1 opacity-60 hover:opacity-100">
                ✕
              </button>
            </div>
            <ul className="space-y-3">
              {rows.map((r) => (
                <li key={r.key} className="flex items-start justify-between gap-4 rounded-lg border border-current/10 p-3">
                  <div className="min-w-0">
                    <p className="font-medium">{r.name}</p>
                    <p className="mt-0.5 text-xs leading-snug opacity-75">{r.text}</p>
                  </div>
                  {"locked" in r ? (
                    <span className="shrink-0 pt-0.5 text-xs font-medium opacity-70">{t.always}</span>
                  ) : (
                    <Switch
                      checked={r.on}
                      onChange={r.set}
                      label={r.name}
                      onClass={saas ? "bg-[#1e3a5f]" : "bg-primary"}
                      offClass="bg-current/25"
                      className="mt-0.5"
                    />
                  )}
                </li>
              ))}
            </ul>
            <p className="text-xs opacity-75">
              <Link href={policyHref} className="underline underline-offset-2">
                {t.more}
              </Link>
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => choose(false, false)} className={`rounded-lg px-4 py-2 font-medium ${outlineBtn}`}>
                {t.none}
              </button>
              <button type="button" onClick={() => choose(analytics, marketing)} className={`rounded-lg px-4 py-2 font-medium ${outlineBtn}`}>
                {t.save}
              </button>
              <button type="button" onClick={() => choose(true, true)} className={`rounded-lg px-4 py-2 font-medium ${primaryBtn}`}>
                {t.all}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
