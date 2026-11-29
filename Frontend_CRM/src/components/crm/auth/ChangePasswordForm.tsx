/**
 * Wymuszona zmiana hasła po zalogowaniu hasłem tymczasowym.
 * Do czasu zapisania nowego hasła CRM (API i strony) pozostaje zablokowany.
 */
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

const MIN_LENGTH = 8;

export function ChangePasswordForm({ agencyName }: { agencyName: string }) {
  const router = useRouter();
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (next.length < MIN_LENGTH) {
      setError(`Nowe hasło musi mieć co najmniej ${MIN_LENGTH} znaków.`);
      return;
    }
    if (next !== repeat) {
      setError("Hasła nie są takie same.");
      return;
    }
    setPending(true);
    try {
      const res = await fetch("/api/crm/auth/change-password", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ new_password: next }),
      });
      const data = (await res.json().catch(() => ({}))) as { detail?: string };
      if (!res.ok) {
        setError(data.detail ?? "Nie udało się zmienić hasła.");
        return;
      }
      // Nowe hasło ustawione: kończymy sesję na haśle tymczasowym i wracamy
      // do logowania, gdzie użytkownik wchodzi już własnym hasłem.
      await fetch("/api/crm/auth/logout", { method: "POST" }).catch(() => {});
      router.replace("/crm/login");
      router.refresh();
    } catch {
      setError("Brak połączenia z serwerem. Spróbuj ponownie.");
    } finally {
      setPending(false);
    }
  }

  async function onLogout() {
    await fetch("/api/crm/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/crm/login");
    router.refresh();
  }

  const field =
    "w-full rounded-agency border border-primary/15 bg-background px-3 py-2.5 text-sm outline-none ring-primary/20 focus:ring-2";

  return (
    <div className="w-full max-w-sm rounded-agency border border-primary/10 bg-background p-6 shadow-lg sm:p-8">
      <div className="space-y-1 text-center">
        <p className="text-xs font-medium tracking-wide text-foreground/45">
          {agencyName}
        </p>
        <h1 className="font-heading text-2xl font-semibold text-foreground">
          Ustaw własne hasło
        </h1>
        <p className="pt-1 text-sm text-foreground/55">
          Logujesz się hasłem tymczasowym. Ustaw własne hasło, a następnie
          zalogujesz się nim ponownie.
        </p>
      </div>

      <form onSubmit={onSubmit} className="mt-6 space-y-3" noValidate>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-foreground/55">
            Nowe hasło (min. {MIN_LENGTH} znaków)
          </span>
          <input
            type="password"
            autoComplete="new-password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            className={field}
            required
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-foreground/55">
            Powtórz nowe hasło
          </span>
          <input
            type="password"
            autoComplete="new-password"
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
            className={field}
            required
          />
        </label>

        {error ? (
          <p
            role="alert"
            className="rounded-agency bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300"
          >
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-agency bg-primary px-4 py-3 text-sm font-medium text-background transition hover:opacity-90 disabled:opacity-60"
        >
          {pending ? "Zapisywanie…" : "Zapisz hasło"}
        </button>
        <button
          type="button"
          onClick={() => void onLogout()}
          className="block w-full pt-1 text-center text-sm text-foreground/55 transition-colors hover:text-primary"
        >
          Wyloguj
        </button>
      </form>
    </div>
  );
}
