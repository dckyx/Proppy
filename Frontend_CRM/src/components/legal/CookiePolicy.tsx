/**
 * Polityka cookies: krótka, tylko konkrety. Lista tego, co faktycznie działa w kodzie,
 * wspólna dla platformy (Proppy) i stron biur.
 */
import type { ReactNode } from "react";
import { OpenCookieSettings } from "@/components/legal/OpenCookieSettings";
import { copy, type Locale } from "@/lib/i18n";

export type CookieController = {
  name: string;
  details: string[];
  site: string;
};

const SKIN = {
  saas: {
    h2: "text-lg font-semibold text-stone-900 dark:text-stone-50",
    btn: "font-medium text-[#1e3a5f] underline underline-offset-2 dark:text-[#9ec5e8]",
    muted: "text-stone-500",
  },
  site: {
    h2: "font-heading text-base font-semibold text-primary",
    btn: "font-medium text-primary underline underline-offset-2",
    muted: "text-foreground/60",
  },
} as const;

export function CookiePolicy({
  locale,
  controller,
  variant,
  privacyHref,
  maps,
  platform,
}: {
  locale: Locale;
  controller: CookieController;
  variant: "saas" | "site";
  privacyHref: string;
  /** Strony biur pokazują mapy ofert (OpenStreetMap). */
  maps: boolean;
  /** Platforma: motyw i logowanie do CRM, Clarity. */
  platform: boolean;
}) {
  const k = SKIN[variant];
  const clarityOn = Boolean(process.env.NEXT_PUBLIC_CLARITY_ID);

  const t = copy(locale, {
    pl: {
      intro: "Pliki cookie i pamięć przeglądarki (localStorage) wykorzystujemy tylko w opisanych niżej celach.",
      necessary: "Niezbędne (bez zgody)",
      analytics: "Analityczne (tylko za zgodą)",
      marketing: "Marketingowe",
      marketingText: "Nie używamy.",
      analyticsNone: "Nie używamy.",
      third: "Usługi zewnętrzne",
      settings: "Zgoda i ustawienia",
      settingsText: "Analityczne pliki uruchamiamy dopiero po Twojej zgodzie. Odmowa nie ogranicza żadnych funkcji strony. Wybór możesz zmienić w każdej chwili ikoną ciasteczka w lewym dolnym rogu lub przyciskiem poniżej; wycofanie zgody usuwa zapisane dane analityczne. Pliki możesz też zablokować w ustawieniach przeglądarki.",
      btn: "Zmień ustawienia cookies",
      admin: "Administrator",
      privacy: "Polityka prywatności",
      updated: "Ostatnia aktualizacja: listopad 2026.",
      necessaryItems: [
        "Wybrany język strony (1 rok).",
        "Twój wybór dotyczący cookies.",
        ...(platform
          ? ["Motyw jasny lub ciemny.", "Logowanie do panelu CRM (sesja odnawiana do 7 dni), tylko dla zalogowanych."]
          : ["Lista ulubionych ofert, zapisywana po kliknięciu serduszka; zostaje tylko w Twojej przeglądarce."]),
        "Ochrona formularzy przed botami (Cloudflare Turnstile, zwykle do końca sesji).",
      ] as string[],
      analyticsItems: platform
        ? clarityOn
          ? ["Statystyki odwiedzin, mapy kliknięć i nagrania sesji na stronie głównej (Microsoft Clarity, do 13 miesięcy). Paneli CRM nie nagrywamy."]
          : []
        : [
            "Anonimowy identyfikator do liczenia unikalnych wyświetleń ofert (1 rok). Na serwerze zapisujemy tylko jego skrót.",
            "Lista ostatnio oglądanych ofert; zostaje tylko w Twojej przeglądarce.",
          ],
      thirdItems: [
        ...(platform && clarityOn ? ["Microsoft Corporation (Clarity): dane analityczne, możliwy transfer poza EOG."] : []),
        "Cloudflare, Inc.: ochrona formularzy (Turnstile).",
        ...(maps ? ["OpenStreetMap Foundation: mapy ofert; serwer map widzi Twój adres IP."] : []),
      ],
      more: "Więcej o danych osobowych w",
    },
    en: {
      intro: "We use cookies and browser storage (localStorage) only for the purposes described below.",
      necessary: "Necessary (no consent needed)",
      analytics: "Analytics (consent only)",
      marketing: "Marketing",
      marketingText: "Not used.",
      analyticsNone: "Not used.",
      third: "External services",
      settings: "Consent and settings",
      settingsText: "We run analytics only after you consent. Refusing does not limit any site feature. You can change your choice at any time with the cookie icon at the bottom left or the button below; withdrawing consent deletes stored analytics data. You can also block cookies in your browser settings.",
      btn: "Change cookie settings",
      admin: "Controller",
      privacy: "Privacy policy",
      updated: "Last updated: November 2026.",
      necessaryItems: [
        "Chosen site language (1 year).",
        "Your cookie choice.",
        ...(platform
          ? ["Light or dark theme.", "Signing in to the CRM panel (session renewed for up to 7 days), signed-in users only."]
          : ["Favourite offers list, saved when you click the heart; stays only in your browser."]),
        "Form bot protection (Cloudflare Turnstile, usually until the session ends).",
      ] as string[],
      analyticsItems: platform
        ? clarityOn
          ? ["Visit statistics, click maps and session recordings on the home page (Microsoft Clarity, up to 13 months). CRM panels are not recorded."]
          : []
        : [
            "Anonymous identifier for counting unique offer views (1 year). The server stores only its hash.",
            "Recently viewed offers list; stays only in your browser.",
          ],
      thirdItems: [
        ...(platform && clarityOn ? ["Microsoft Corporation (Clarity): analytics data, possible transfer outside the EEA."] : []),
        "Cloudflare, Inc.: form protection (Turnstile).",
        ...(maps ? ["OpenStreetMap Foundation: offer maps; the map server sees your IP address."] : []),
      ],
      more: "More about personal data in the",
    },
  });

  const list = (items: string[]) => (
    <ul className="list-disc space-y-1 pl-5">
      {items.map((x) => (
        <li key={x}>{x}</li>
      ))}
    </ul>
  );
  const section = (title: string, body: ReactNode) => (
    <section className="space-y-2">
      <h2 className={k.h2}>{title}</h2>
      {body}
    </section>
  );

  return (
    <>
      <p>{t.intro}</p>
      {section(t.necessary, list(t.necessaryItems))}
      {section(t.analytics, t.analyticsItems.length ? list(t.analyticsItems) : <p>{t.analyticsNone}</p>)}
      {section(t.marketing, <p>{t.marketingText}</p>)}
      {section(
        t.third,
        <ul className="list-disc space-y-1 pl-5">
          {t.thirdItems.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>,
      )}
      {section(
        t.settings,
        <div className="space-y-3">
          <p>{t.settingsText}</p>
          <OpenCookieSettings label={t.btn} className={k.btn} />
        </div>,
      )}
      {section(
        t.admin,
        <div className="space-y-2">
          <p>
            {controller.name}
            {controller.details.length ? <> · {controller.details.join(" · ")}</> : null}
          </p>
          <p>
            {t.more}{" "}
            <a href={privacyHref} className={k.btn}>
              {t.privacy}
            </a>
            .
          </p>
        </div>,
      )}
      <p className={`text-sm ${k.muted}`}>{t.updated}</p>
    </>
  );
}
