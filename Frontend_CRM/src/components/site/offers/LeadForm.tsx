"use client";

import { useState, type FormEvent } from "react";
import { Turnstile, TURNSTILE_SITE_KEY } from "@/components/ui/Turnstile";
import { AnimatePresence, motion } from "motion/react";
import { Collapse } from "@/components/ui/Collapse";
import { leadCreateSchema } from "@/schemas/lead";
import { mapApiErrorBody } from "@/lib/core/api-errors";
import { useLocale } from "@/lib/i18n";

type LeadFormProps = {
  propertyId: number;
  propertyTitle: string;
};

export function LeadForm({ propertyId, propertyTitle }: LeadFormProps) {
  const { t } = useLocale();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState(() =>
    t("public.lead.messageDefault", { title: propertyTitle }),
  );
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);
  const [captcha, setCaptcha] = useState("");
  const [captchaReset, setCaptchaReset] = useState(0);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = leadCreateSchema.safeParse({
      property: propertyId,
      name,
      email,
      phone,
      message,
    });
    if (!parsed.success) {
      // komunikaty schematu są po polsku, więc mapujemy je na klucze słownika
      const known: Record<string, string> = {
        "Podaj imię i nazwisko": "public.lead.errName",
        "Podaj prawidłowy e-mail": "public.lead.errEmail",
        "Podaj e-mail lub telefon": "public.lead.errContact",
      };
      const msg = parsed.error.issues[0]?.message;
      setError(
        msg ? (known[msg] ? t(known[msg]) : msg) : t("public.lead.formError"),
      );
      return;
    }

    setPending(true);
    try {
      const res = await fetch("/api/public/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...parsed.data, turnstile_token: captcha }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const mapped = mapApiErrorBody(
          data,
          res.status,
          t("public.lead.formError"),
        );
        setError(mapped.message);
        return;
      }
      setDone(true);
    } catch {
      setError(t("common.error"));
    } finally {
      setPending(false);
      setCaptcha("");
      setCaptchaReset((n) => n + 1);
    }
  }

  if (done) {
    return (
      <motion.div
        role="status"
        aria-live="polite"
        initial={{ opacity: 0, y: 10, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="rounded-agency border border-primary/10 bg-primary/5 px-4 py-5 text-sm text-foreground/70"
      >
        {t("public.lead.success")}
      </motion.div>
    );
  }

  const invalid = Boolean(error);

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-3"
      noValidate
      aria-busy={pending}
    >
      <label className="block space-y-1 text-sm" htmlFor="lead-name">
        <span className="text-xs text-foreground/50">
          {t("public.lead.name")}
        </span>
        <input
          id="lead-name"
          name="name"
          required
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={invalid}
          aria-describedby={error ? "lead-error" : undefined}
          className="w-full rounded-agency border border-primary/15 bg-background px-3 py-2.5"
        />
      </label>
      <label className="block space-y-1 text-sm" htmlFor="lead-email">
        <span className="text-xs text-foreground/50">
          {t("public.lead.email")}
        </span>
        <input
          id="lead-email"
          name="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={invalid}
          className="w-full rounded-agency border border-primary/15 bg-background px-3 py-2.5"
        />
      </label>
      <label className="block space-y-1 text-sm" htmlFor="lead-phone">
        <span className="text-xs text-foreground/50">
          {t("public.lead.phone")}
        </span>
        <input
          id="lead-phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          aria-invalid={invalid}
          className="w-full rounded-agency border border-primary/15 bg-background px-3 py-2.5"
        />
      </label>
      <label className="block space-y-1 text-sm" htmlFor="lead-message">
        <span className="text-xs text-foreground/50">
          {t("public.lead.message")}
        </span>
        <textarea
          id="lead-message"
          name="message"
          rows={4}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          aria-invalid={invalid}
          className="w-full rounded-agency border border-primary/15 bg-background px-3 py-2.5"
        />
      </label>
      <AnimatePresence initial={false}>
        {error ? (
          <Collapse key="error">
            <p
              id="lead-error"
              role="alert"
              aria-live="assertive"
              className="rounded-agency bg-red-500/10 px-3 py-2 text-sm text-red-700"
            >
              {error}
            </p>
          </Collapse>
        ) : null}
      </AnimatePresence>
      <Turnstile onToken={setCaptcha} resetSignal={captchaReset} />
      <button
        type="submit"
        disabled={pending || (Boolean(TURNSTILE_SITE_KEY) && !captcha)}
        aria-disabled={pending}
        className="site-btn w-full rounded-agency bg-primary px-4 py-3 text-sm font-medium text-background transition hover:bg-secondary disabled:opacity-60"
      >
        {pending ? t("public.lead.sending") : t("public.lead.submit")}
      </button>
    </form>
  );
}
