/** Widżet Cloudflare Turnstile (CAPTCHA) */
"use client";

import { useEffect, useRef } from "react";

export const TURNSTILE_SITE_KEY =
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

const SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type TurnstileApi = {
  render: (
    el: HTMLElement,
    opts: {
      sitekey: string;
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => boolean | void;
      appearance?: "always" | "execute" | "interaction-only";
      retry?: "auto" | "never";
      "refresh-expired"?: "auto" | "manual" | "never";
    },
  ) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

/** Ładuje skrypt Cloudflare tylko raz na stronę */
function loadScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.turnstile) return resolve();
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${SCRIPT_SRC}"]`,
    );
    const script = existing ?? document.createElement("script");
    script.addEventListener("load", () => resolve(), { once: true });
    script.addEventListener("error", () => reject(new Error("turnstile")), {
      once: true,
    });
    if (!existing) {
      script.src = SCRIPT_SRC;
      script.async = true;
      document.head.appendChild(script);
    }
  });
}

type Props = {
  onToken: (token: string) => void;
  resetSignal?: number;
  className?: string;
};

/** Czeka chwilę na token (widget działa w tle), a gdy go nie ma, zwraca pusty tekst */
export async function waitForToken(
  getToken: () => string,
  timeoutMs = 5000,
): Promise<string> {
  const start = Date.now();
  while (!getToken() && Date.now() - start < timeoutMs) {
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  return getToken();
}

export function Turnstile({ onToken, resetSignal = 0, className }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || !boxRef.current) return;
    let cancelled = false;
    loadScript()
      .then(() => {
        if (cancelled || !boxRef.current || !window.turnstile) return;
        widgetId.current = window.turnstile.render(boxRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          callback: (token) => onTokenRef.current(token),
          // widget jest niewidoczny, dopóki Cloudflare nie wymaga interakcji
          appearance: "interaction-only",
          retry: "auto",
          "refresh-expired": "auto",
          "expired-callback": () => onTokenRef.current(""),
          // błąd obsługujemy po cichu: Cloudflare próbuje sam od nowa i nic nie pokazuje
          "error-callback": () => {
            onTokenRef.current("");
            return true;
          },
        });
      })
      .catch(() => onTokenRef.current(""));
    return () => {
      cancelled = true;
      if (widgetId.current && window.turnstile)
        window.turnstile.remove(widgetId.current);
      widgetId.current = null;
    };
  }, []);

  useEffect(() => {
    if (resetSignal > 0 && widgetId.current && window.turnstile) {
      window.turnstile.reset(widgetId.current);
    }
  }, [resetSignal]);

  if (!TURNSTILE_SITE_KEY) return null;
  return <div ref={boxRef} className={className} />;
}
