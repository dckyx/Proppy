/**
 * Logowanie do panelu platformy: login + hasło, potem potwierdzenie odciskiem palca / kluczem
 * (WebAuthn). Zwykły, czytelny formularz; kolory zależą od motywu panelu (jasny / ciemny).
 */
"use client";

import { Eye, EyeOff, Fingerprint, Loader2, LockKeyhole, User } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ProppyLogo } from "@/components/brand/ProppyLogo";
import { call, login } from "@/lib/platform/platform-admin";
import { errorText } from "./ui";

const FIELD =
  "w-full rounded-xl border border-stone-300 bg-white py-3 pl-11 pr-4 text-sm text-stone-900 outline-none transition placeholder:text-stone-400 focus:border-[#1e3a5f] focus:ring-4 focus:ring-[#1e3a5f]/10 dark:border-[#2c3e5c] dark:bg-[#0f192c] dark:text-stone-50 dark:placeholder:text-[#8493ad] dark:focus:border-[#9ec5e8] dark:focus:ring-[#9ec5e8]/10";

export function PlatformLogin({ onDone }: { onDone: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      await login(username.trim(), password);
      onDone();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#f7f8fa] px-4 py-10 text-stone-900 dark:bg-[#0b1322] dark:text-stone-50">
      <main className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <ProppyLogo className="h-9" />
          <h1 className="mt-6 font-[family-name:var(--font-saas-display)] text-2xl font-semibold tracking-tight">
            Panel platformy
          </h1>
          <p className="mt-1.5 text-sm text-stone-500 dark:text-[#a9b6cc]">
            Zaloguj się kontem administratora platformy.
          </p>
        </div>

        <form
          onSubmit={submit}
          className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm dark:border-[#24344f] dark:bg-[#131f35]"
        >
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-stone-700 dark:text-stone-300">
              Login
            </span>
            <span className="relative block">
              <User className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400 dark:text-[#8493ad]" />
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                autoFocus
                required
                className={FIELD}
              />
            </span>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-stone-700 dark:text-stone-300">
              Hasło
            </span>
            <span className="relative block">
              <LockKeyhole className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400 dark:text-[#8493ad]" />
              <input
                type={show ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
                className={`${FIELD} pr-11`}
              />
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                aria-label={show ? "Ukryj hasło" : "Pokaż hasło"}
                className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-stone-400 transition hover:bg-stone-100 hover:text-stone-700 dark:hover:bg-white/10 dark:hover:text-stone-200"
              >
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </span>
          </label>

          {error ? (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
            >
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={pending || !username || !password}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1e3a5f] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#16304f] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#9ec5e8] dark:text-[#0b1322] dark:hover:bg-white"
          >
            {pending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Potwierdź na urządzeniu…
              </>
            ) : (
              "Zaloguj"
            )}
          </button>
        </form>

        <p className="mt-5 flex items-center justify-center gap-2 text-center text-xs text-stone-500 dark:text-[#8493ad]">
          <Fingerprint className="h-4 w-4 shrink-0" />
          Po podaniu hasła potwierdzisz logowanie odciskiem palca lub kluczem.
        </p>
      </main>
    </div>
  );
}

/** Pomocnik dla innych komponentów: wylogowanie. */
export const logout = () => call("POST", "logout", {});
