/** Formularz kontaktowy, w którym klient prosi o założenie biura (zakłada je administrator platformy) */
"use client";

import { CheckCircle2 } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import {
  Turnstile,
  TURNSTILE_SITE_KEY,
  waitForToken,
} from "@/components/ui/Turnstile";
import { copy, useLocale } from "@/lib/i18n";
import { sendContact } from "@/lib/platform/platform";

const field =
  "mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm text-stone-900 outline-none transition focus:border-[#1e3a5f] focus:ring-4 focus:ring-[#1e3a5f]/10 dark:border-[#2c3e5c] dark:bg-[#131f35] dark:text-stone-50 dark:focus:border-[#9ec5e8] dark:focus:ring-[#9ec5e8]/10";

export function ContactForm() {
  const { locale } = useLocale();
  const t = copy(locale, {
    pl: {
      name: "Imię i nazwisko",
      agency: "Nazwa biura",
      email: "E-mail",
      phone: "Telefon (opcjonalnie)",
      message: "Wiadomość",
      messageHint:
        "Napisz, czym zajmuje się biuro i czego potrzebujesz. Odezwiemy się :)",
      send: "Wyślij zapytanie",
      sending: "Wysyłanie…",
      doneTitle: "Dziękujemy, wiadomość dotarła",
      doneBody:
        "Odpowiadamy w dni robocze. Konto biura zakładamy po kontakcie z Tobą.",
      again: "Wyślij kolejną",
    },
    en: {
      name: "Full name",
      agency: "Agency name",
      email: "Email",
      phone: "Phone (optional)",
      message: "Message",
      messageHint:
        "Tell us about your agency and what you need. We will set up the account and get back to you with access.",
      send: "Send request",
      sending: "Sending…",
      doneTitle: "Thank you, your message arrived",
      doneBody:
        "We reply on business days. We create the agency account after contacting you.",
      again: "Send another",
    },
  });
  const [form, setForm] = useState({
    name: "",
    agency_name: "",
    email: "",
    phone: "",
    message: "",
    website: "",
  });
  const captchaRef = useRef("");
  const [reset, setReset] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const token = TURNSTILE_SITE_KEY
        ? await waitForToken(() => captchaRef.current)
        : "";
      await sendContact({ ...form, turnstile_token: token });
      setDone(true);
      setForm({
        name: "",
        agency_name: "",
        email: "",
        phone: "",
        message: "",
        website: "",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Błąd.");
    } finally {
      setPending(false);
      captchaRef.current = "";
      setReset((n) => n + 1);
    }
  }

  if (done) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-8 text-center dark:border-emerald-900 dark:bg-emerald-950/30">
        <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
        <h2 className="mt-4 text-xl font-semibold text-stone-900 dark:text-stone-50">
          {t.doneTitle}
        </h2>
        <p className="mt-2 text-sm text-stone-600 dark:text-[#a9b6cc]">
          {t.doneBody}
        </p>
        <button
          onClick={() => setDone(false)}
          className="mt-5 text-sm font-medium text-[#1e3a5f] underline-offset-4 hover:underline dark:text-[#9ec5e8]"
        >
          {t.again}
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={submit}
      className="space-y-5 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8 dark:border-[#24344f] dark:bg-[#131f35]/60"
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block text-sm font-medium text-stone-700 dark:text-stone-300">
          {t.name}
          <input
            required
            className={field}
            value={form.name}
            onChange={set("name")}
            autoComplete="name"
          />
        </label>
        <label className="block text-sm font-medium text-stone-700 dark:text-stone-300">
          {t.agency}
          <input
            className={field}
            value={form.agency_name}
            onChange={set("agency_name")}
            autoComplete="organization"
          />
        </label>
        <label className="block text-sm font-medium text-stone-700 dark:text-stone-300">
          {t.email}
          <input
            required
            type="email"
            className={field}
            value={form.email}
            onChange={set("email")}
            autoComplete="email"
          />
        </label>
        <label className="block text-sm font-medium text-stone-700 dark:text-stone-300">
          {t.phone}
          <input
            className={field}
            value={form.phone}
            onChange={set("phone")}
            autoComplete="tel"
          />
        </label>
      </div>
      <label className="block text-sm font-medium text-stone-700 dark:text-stone-300">
        {t.message}
        <textarea
          rows={5}
          className={field}
          value={form.message}
          onChange={set("message")}
        />
        <span className="mt-1 block text-xs font-normal text-stone-500">
          {t.messageHint}
        </span>
      </label>
      <input
        tabIndex={-1}
        autoComplete="off"
        aria-hidden
        className="absolute -left-[9999px] h-0 w-0 opacity-0"
        value={form.website}
        onChange={set("website")}
        name="website"
      />
      <Turnstile
        onToken={(token) => {
          captchaRef.current = token;
        }}
        resetSignal={reset}
      />
      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-full bg-[#1e3a5f] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[#16304f] disabled:opacity-50 dark:bg-[#9ec5e8] dark:text-stone-950 dark:hover:bg-white"
      >
        {pending ? t.sending : t.send}
      </button>
    </form>
  );
}
