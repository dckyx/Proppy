/** Formularz logowania do panelu CRM biura */
"use client";

import { useRef, useState, type FormEvent } from "react";
import {
  Turnstile,
  TURNSTILE_SITE_KEY,
  waitForToken,
} from "@/components/ui/Turnstile";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import FadeContent from "@/components/vendor/react-bits/FadeContent";
import SpotlightCard from "@/components/vendor/react-bits/SpotlightCard";
import { copy, useLocale } from "@/lib/i18n";
import { loginSchema } from "@/schemas/auth";
import type { AgencyPublicProfile } from "@/types";

type CrmLoginFormProps = {
  agency: AgencyPublicProfile | null;
};

/** Odpowiedź z błędem weryfikacji Turnstile (kod jest w `code` albo w `body.code`) */
function isTurnstileError(data: { code?: string; body?: { code?: string } }) {
  return data.code === "turnstile" || data.body?.code === "turnstile";
}

export function CrmLoginForm({ agency }: CrmLoginFormProps) {
  const { t, locale } = useLocale();
  const f = copy(locale, {
    pl: {
      forgot: "Nie pamiętasz hasła?",
      back: "Wróć do logowania",
      resetTitle: "Przypomnienie hasła",
      resetHint:
        "Podaj swój login. Nowe hasło tymczasowe wyślemy na prywatny adres e-mail przypisany do konta.",
      resetSubmit: "Wyślij nowe hasło",
      resetPending: "Wysyłanie…",
      resetDone:
        "Jeśli konto istnieje i ma prywatny adres e-mail, wysłaliśmy na niego nowe hasło tymczasowe. Po zalogowaniu ustawisz własne hasło.",
      resetFailed: "Nie udało się wysłać wiadomości.",
    },
    en: {
      forgot: "Forgot your password?",
      back: "Back to sign in",
      resetTitle: "Password reminder",
      resetHint:
        "Enter your login. We will send a new temporary password to the private email address on your account.",
      resetSubmit: "Send new password",
      resetPending: "Sending…",
      resetDone:
        "If the account exists and has a private email address, we sent a new temporary password to it. You will set your own password after signing in.",
      resetFailed: "Could not send the message.",
    },
  });
  const [mode, setMode] = useState<"login" | "reset">("login");
  const [notice, setNotice] = useState<string | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/crm/dashboard";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [captchaReset, setCaptchaReset] = useState(0);
  const captchaRef = useRef("");
  const onCaptchaToken = (token: string) => {
    captchaRef.current = token;
  };
  // token Turnstile jest jednorazowy, więc po każdej próbie prosimy o nowy
  const renewCaptcha = () => {
    captchaRef.current = "";
    setCaptchaReset((n) => n + 1);
  };
  // token pobieramy tuż przed wysłaniem (widget działa w tle), formularz nigdy nie jest zablokowany
  const currentToken = () =>
    TURNSTILE_SITE_KEY ? waitForToken(() => captchaRef.current) : "";

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? t("crm.login.checkForm"));
      return;
    }

    setPending(true);
    try {
      const token = await currentToken();
      const res = await fetch("/api/crm/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...parsed.data, turnstile_token: token }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        detail?: string;
        code?: string;
        body?: { code?: string };
        user?: { must_change_password?: boolean };
      };
      if (!res.ok) {
        // weryfikacja Turnstile nie wyszła: bez komunikatu, token odnawia się sam
        if (!isTurnstileError(data)) {
          setError(data.detail ?? t("crm.login.failed"));
        }
        return;
      }
      // hasło tymczasowe: najpierw trzeba ustawić własne
      if (data.user?.must_change_password) {
        router.replace("/crm/change-password");
        router.refresh();
        return;
      }
      router.replace(nextPath.startsWith("/crm") ? nextPath : "/crm/dashboard");
      router.refresh();
    } catch {
      setError(t("crm.login.network"));
    } finally {
      setPending(false);
      renewCaptcha();
    }
  }

  async function onReset(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!email.trim()) {
      setError(t("crm.login.checkForm"));
      return;
    }
    setPending(true);
    try {
      const token = await currentToken();
      const res = await fetch("/api/crm/auth/forgot-password", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login: email.trim(), turnstile_token: token }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        detail?: string;
        code?: string;
        body?: { code?: string };
      };
      if (!res.ok) {
        if (!isTurnstileError(data)) setError(data.detail ?? f.resetFailed);
        return;
      }
      setNotice(f.resetDone);
    } catch {
      setError(t("crm.login.network"));
    } finally {
      setPending(false);
      renewCaptcha();
    }
  }

  function switchMode(next: "login" | "reset") {
    setMode(next);
    setError(null);
    setNotice(null);
  }

  return (
    <FadeContent blur className="w-full max-w-sm">
      <SpotlightCard
        className="p-6 shadow-lg sm:p-8"
        spotlightColor="rgba(196, 165, 116, 0.28)"
      >
        <div className="space-y-1 text-center">
          <p className="text-xs font-medium tracking-wide text-foreground/45">
            CRM
          </p>
          <h1 className="font-heading text-2xl font-semibold text-foreground">
            {agency?.name ?? t("crm.login.title")}
          </h1>
          <p className="pt-1 text-sm text-foreground/55">
            {mode === "reset" ? f.resetTitle : t("crm.login.subtitle")}
          </p>
        </div>

        <form
          onSubmit={mode === "reset" ? onReset : onSubmit}
          className="mt-6 space-y-3"
          noValidate
        >
          {mode === "reset" ? (
            <p className="text-sm text-foreground/60">{f.resetHint}</p>
          ) : null}
          <label className="block space-y-1.5" htmlFor="crm-login-email">
            <span className="text-xs font-medium text-foreground/55">
              {t("crm.login.email")}
            </span>
            <input
              id="crm-login-email"
              type="text"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="jan@biuro.pl"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "crm-login-error" : undefined}
              className="w-full rounded-agency border border-primary/15 bg-background px-3 py-2.5 text-sm outline-none ring-primary/20 focus:ring-2"
              required
            />
          </label>
          {mode === "login" ? (
            <label className="block space-y-1.5" htmlFor="crm-login-password">
              <span className="text-xs font-medium text-foreground/55">
                {t("crm.login.password")}
              </span>
              <input
                id="crm-login-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                aria-invalid={Boolean(error)}
                className="w-full rounded-agency border border-primary/15 bg-background px-3 py-2.5 text-sm outline-none ring-primary/20 focus:ring-2"
                required
              />
            </label>
          ) : null}

          {notice ? (
            <p
              role="status"
              className="rounded-agency bg-emerald-500/10 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-300"
            >
              {notice}
            </p>
          ) : null}

          {error ? (
            <p
              id="crm-login-error"
              role="alert"
              className="rounded-agency bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300"
            >
              {error}
            </p>
          ) : null}

          <Turnstile
            key={mode}
            onToken={onCaptchaToken}
            resetSignal={captchaReset}
          />

          <button
            type="submit"
            disabled={pending}
            aria-disabled={pending}
            className="w-full rounded-agency bg-primary px-4 py-3 text-sm font-medium text-background transition hover:opacity-90 disabled:opacity-60"
          >
            {mode === "reset"
              ? pending
                ? f.resetPending
                : f.resetSubmit
              : pending
                ? t("crm.login.submitting")
                : t("crm.login.submit")}
          </button>
          <button
            type="button"
            onClick={() => switchMode(mode === "login" ? "reset" : "login")}
            className="block w-full pt-1 text-center text-sm text-foreground/55 transition-colors hover:text-primary"
          >
            {mode === "login" ? f.forgot : f.back}
          </button>
        </form>

        <Link
          href="/"
          className="mt-6 block text-center text-sm text-foreground/55 transition-colors hover:text-primary"
        >
          {t("crm.login.publicSite")}
        </Link>
      </SpotlightCard>
    </FadeContent>
  );
}
