/**
 * Kreator tworzenia konta agenta (administrator).
 *
 *   1. Dane: imię, nazwisko, e-mail, telefon.
 *   2. Rola i zdjęcie.
 *   3. Podsumowanie i utworzenie konta.
 *   4. Gotowe: hasło tymczasowe do skopiowania (pokazywane tylko raz).
 *
 * Konto powstaje dopiero w kroku 3; zdjęcie jest wgrywane zaraz po utworzeniu.
 */
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Check,
  ChevronRight,
  Copy,
  Loader2,
  UserPlus,
} from "@/components/crm/icons";
import {
  Avatar,
  buttonClass,
  FormField,
  Modal,
  SegmentedControl,
  useToast,
} from "@/components/crm/ui";
import { inputClass } from "@/components/crm/ui/form";
import {
  inviteTeamUser,
  uploadTeamUserPhoto,
  type TeamUser,
} from "@/lib/crm/users";
import type { UserRole } from "@/types/user";

type Step = 0 | 1 | 2 | 3;

const STEPS = ["Dane", "Rola i zdjęcie", "Podsumowanie"];

const ROLE_OPTIONS: { value: UserRole; label: string }[] = [
  { value: "user", label: "Agent" },
  { value: "admin", label: "Administrator" },
];

const ROLE_HINT: Record<UserRole, string> = {
  user: "Prowadzi własne oferty i klientów, edytuje tylko swój profil.",
  admin:
    "Pełny dostęp: zarządza zespołem, stroną biura i widzi wszystkie dane.",
};

/** Część lokalna adresu z imienia i nazwiska: jan.kowalski (bez polskich znaków). */
function localPartOf(first: string, last: string): string {
  const clean = (v: string) =>
    v
      .toLowerCase()
      .replace(/ł/g, "l")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "");
  return [clean(first), clean(last)].filter(Boolean).join(".");
}

/** Domena biura z adresu, pod którym działa panel (bez portu i „www.”). */
function agencyDomain(): string {
  return window.location.hostname.replace(/^www\./, "");
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Props = {
  onClose: () => void;
  /** Wywoływane po utworzeniu konta (odświeżenie listy zespołu). */
  onCreated: () => void;
};

export function CreateMemberWizard({ onClose, onCreated }: Props) {
  const { error } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<Step>(0);
  const [dir, setDir] = useState(1);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [domain] = useState(agencyDomain);
  // Adres domyślnie wynika z imienia i nazwiska, dopóki użytkownik go nie zmieni.
  const [localTouched, setLocalTouched] = useState(false);
  const [localEdit, setLocalEdit] = useState("");
  const [custom, setCustom] = useState(false);
  const [customEmail, setCustomEmail] = useState("");
  const [personalEmail, setPersonalEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<UserRole>("user");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState<TeamUser | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  const preview = useMemo(
    () => (file ? URL.createObjectURL(file) : null),
    [file],
  );
  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const name = [firstName, lastName].filter(Boolean).join(" ").trim();
  const local = localTouched ? localEdit : localPartOf(firstName, lastName);
  const email = custom ? customEmail.trim() : local ? `${local}@${domain}` : "";
  const emailValid = EMAIL_RE.test(email);
  const personalValid = EMAIL_RE.test(personalEmail.trim());
  const canNext =
    step === 0 ? emailValid && personalValid && firstName.trim() !== "" : true;

  function go(next: Step) {
    setDir(next > step ? 1 : -1);
    setStep(next);
  }

  function pickFile(f: File | null) {
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) {
      error("Zbyt duży plik", "Zdjęcie może mieć do 5 MB.");
      return;
    }
    setFile(f);
  }

  async function create() {
    setSaving(true);
    try {
      const user = await inviteTeamUser({
        email,
        personal_email: personalEmail.trim(),
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        phone: phone.trim(),
        role,
      });
      if (file) {
        try {
          await uploadTeamUserPhoto(user.id, file);
        } catch {
          setPhotoFailed(true);
        }
      }
      setCreated(user);
      setDir(1);
      setStep(3);
      onCreated();
    } catch (e) {
      error(
        "Nie utworzono konta",
        e instanceof Error ? e.message : "Spróbuj ponownie.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function copyPassword() {
    if (!created?.temporary_password) return;
    try {
      await navigator.clipboard.writeText(created.temporary_password);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      error("Nie skopiowano", "Zaznacz hasło i skopiuj je ręcznie.");
    }
  }

  /* ----------------------------- stopka ----------------------------- */

  const footer =
    step === 3 ? (
      <button
        type="button"
        onClick={onClose}
        className={`${buttonClass("primary")} ml-auto`}
      >
        Gotowe
      </button>
    ) : (
      <>
        <button
          type="button"
          onClick={() => (step === 0 ? onClose() : go((step - 1) as Step))}
          disabled={saving}
          className={buttonClass("ghost")}
        >
          {step === 0 ? "Anuluj" : "Wstecz"}
        </button>
        {step < 2 ? (
          <button
            type="button"
            disabled={!canNext}
            onClick={() => go((step + 1) as Step)}
            className={buttonClass("primary")}
          >
            Dalej
            <ChevronRight size={16} strokeWidth={1.75} aria-hidden />
          </button>
        ) : (
          <button
            type="button"
            disabled={saving}
            onClick={() => void create()}
            className={buttonClass("primary")}
          >
            {saving ? (
              <Loader2
                size={15}
                strokeWidth={1.75}
                className="animate-spin"
                aria-hidden
              />
            ) : (
              <UserPlus size={15} strokeWidth={1.75} aria-hidden />
            )}
            Utwórz konto
          </button>
        )}
      </>
    );

  /* ----------------------------- treść ----------------------------- */

  let body: React.ReactNode;
  if (step === 0) {
    body = (
      <div className="space-y-4">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <FormField label="Imię">
            <input
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className={inputClass}
              autoFocus
              autoComplete="off"
            />
          </FormField>
          <FormField label="Nazwisko">
            <input
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className={inputClass}
              autoComplete="off"
            />
          </FormField>
        </div>
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-foreground/65">
            Adres e-mail (login)
          </span>
          {custom ? (
            <input
              type="email"
              value={customEmail}
              onChange={(e) => setCustomEmail(e.target.value)}
              className={inputClass}
              placeholder="adres@inna-domena.pl"
              autoComplete="off"
            />
          ) : (
            <div className="flex items-stretch overflow-hidden rounded-md border border-primary/15 focus-within:border-primary/40">
              <input
                value={local}
                onChange={(e) => {
                  setLocalTouched(true);
                  setLocalEdit(
                    e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ""),
                  );
                }}
                className="min-w-0 flex-1 bg-background px-3 py-2 text-sm outline-none"
                placeholder="imie.nazwisko"
                autoComplete="off"
                aria-label="Część adresu przed @"
              />
              <span className="flex items-center bg-primary/5 px-3 text-sm text-foreground/60">
                @{domain}
              </span>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-foreground/50">
            <span>
              {custom
                ? "Własny adres nie będzie połączony ze skrzynką biura."
                : "Adres w domenie biura. Uzupełnia się z imienia i nazwiska."}
            </span>
            <button
              type="button"
              onClick={() => setCustom((v) => !v)}
              className="font-medium text-primary hover:underline"
            >
              {custom ? "Użyj adresu w domenie biura" : "Podaj inny adres"}
            </button>
          </div>
          {email && !emailValid ? (
            <p className="text-xs text-red-700">Podaj poprawny adres e-mail.</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <FormField
            label="Prywatny adres e-mail"
            hint="Wyślemy tu dane logowania i hasło tymczasowe. Na ten adres przyjdzie też nowe hasło, gdy ktoś użyje przypomnienia hasła."
          >
            <input
              type="email"
              value={personalEmail}
              onChange={(e) => setPersonalEmail(e.target.value)}
              className={inputClass}
              placeholder="jan.kowalski@gmail.com"
              autoComplete="off"
            />
          </FormField>
          {personalEmail && !personalValid ? (
            <p className="text-xs text-red-700">Podaj poprawny adres e-mail.</p>
          ) : null}
        </div>
        <FormField label="Telefon (opcjonalnie)">
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className={inputClass}
            inputMode="tel"
            autoComplete="off"
          />
        </FormField>
      </div>
    );
  } else if (step === 1) {
    body = (
      <div className="space-y-6">
        <div className="space-y-2">
          <span className="text-xs font-medium text-foreground/65">Rola</span>
          <SegmentedControl
            ariaLabel="Rola nowego użytkownika"
            value={role}
            onChange={setRole}
            options={ROLE_OPTIONS.filter((o) => o.value === "user")}
          />
          <p className="text-xs text-foreground/55">{ROLE_HINT[role]}</p>
          {(
            <p className="text-xs text-foreground/55">
              Uprawnienia administratora nadaje superadmin w panelu platformy.
            </p>
          )}
        </div>

        <div className="flex items-center gap-4">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={preview}
              alt=""
              className="h-20 w-20 shrink-0 rounded-full object-cover"
            />
          ) : (
            <span className="[&>span]:h-20 [&>span]:w-20 [&>span]:text-xl">
              <Avatar name={name || email || "?"} size="lg" />
            </span>
          )}
          <div className="space-y-1.5">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className={buttonClass("secondary", "sm")}
              >
                {file ? "Zmień zdjęcie" : "Dodaj zdjęcie"}
              </button>
              {file ? (
                <button
                  type="button"
                  onClick={() => {
                    setFile(null);
                    if (fileRef.current) fileRef.current.value = "";
                  }}
                  className={buttonClass("ghost", "sm")}
                >
                  Usuń
                </button>
              ) : null}
            </div>
            <p className="text-[11px] text-foreground/45">
              Opcjonalne. JPG, PNG, WebP lub GIF, do 5 MB. Można dodać później.
            </p>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
            />
          </div>
        </div>
      </div>
    );
  } else if (step === 2) {
    const rows: [string, string][] = [
      ["Imię i nazwisko", name || "-"],
      ["E-mail (login)", email],
      ["Prywatny e-mail", personalEmail.trim()],
      ["Telefon", phone.trim() || "-"],
      ["Rola", role === "admin" ? "Administrator" : "Agent"],
      ["Zdjęcie", file ? file.name : "Brak"],
    ];
    body = (
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={preview}
              alt=""
              className="h-12 w-12 rounded-full object-cover"
            />
          ) : (
            <Avatar name={name || email} size="lg" />
          )}
          <p className="text-sm text-foreground/65">
            Sprawdź dane. Na prywatny adres wyślemy login i hasło tymczasowe, a
            przy pierwszym logowaniu trzeba będzie ustawić własne hasło.
          </p>
        </div>
        <dl className="divide-y divide-primary/8 rounded-md border border-primary/10">
          {rows.map(([k, v]) => (
            <div
              key={k}
              className="flex items-baseline justify-between gap-4 px-3 py-2.5"
            >
              <dt className="text-xs text-foreground/55">{k}</dt>
              <dd className="min-w-0 truncate text-sm font-medium text-foreground">
                {v}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    );
  } else {
    body = (
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-700">
            <Check size={20} strokeWidth={2} aria-hidden />
          </span>
          <div>
            <p className="text-sm font-semibold text-foreground">
              Konto utworzone: {name || email}
            </p>
            <p className="text-xs text-foreground/55">
              Osoba może się już logować.
            </p>
          </div>
        </div>

        {created?.email_sent ? (
          <div className="space-y-2 rounded-md border border-primary/10 bg-primary/[0.03] p-4 text-sm">
            <p>
              Wysłaliśmy login i hasło tymczasowe na{" "}
              <strong>{personalEmail.trim()}</strong>.
            </p>
            <p className="text-xs text-foreground/55">
              Login do CRM: <strong>{created.email}</strong>. Przy pierwszym
              logowaniu system poprosi o ustawienie własnego hasła.
            </p>
          </div>
        ) : (
          <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50 p-4 text-amber-950">
            <p className="text-sm font-medium">
              Konto jest gotowe, ale wiadomość nie wyszła.
            </p>
            <p className="text-xs">
              Przekaż dane osobiście. Hasło widać tylko teraz, a przy pierwszym
              logowaniu trzeba będzie ustawić własne.
            </p>
            <div className="flex items-baseline justify-between gap-4 text-sm">
              <span className="text-xs">Login</span>
              <span className="font-medium">{created?.email}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs">Hasło tymczasowe</span>
              <span className="flex items-center gap-2">
                <code className="rounded bg-white px-2 py-1 text-sm font-semibold tracking-wide">
                  {created?.temporary_password}
                </code>
                <button
                  type="button"
                  onClick={() => void copyPassword()}
                  className={buttonClass("secondary", "sm")}
                >
                  {copied ? (
                    <Check size={13} strokeWidth={2} aria-hidden />
                  ) : (
                    <Copy size={13} strokeWidth={1.75} aria-hidden />
                  )}
                  {copied ? "Skopiowano" : "Kopiuj"}
                </button>
              </span>
            </div>
          </div>
        )}

        {photoFailed ? (
          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Nie udało się wgrać zdjęcia. Dodasz je później w edycji profilu.
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <Modal
      size="lg"
      title="Nowy użytkownik"
      subtitle={step < 3 ? <Stepper step={step} /> : "Gotowe"}
      onClose={saving ? () => {} : onClose}
      footer={footer}
    >
      <AnimatePresence mode="wait" initial={false} custom={dir}>
        <motion.div
          key={step}
          initial={{ opacity: 0, x: dir * 18 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: dir * -18 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        >
          {body}
        </motion.div>
      </AnimatePresence>
    </Modal>
  );
}

function Stepper({ step }: { step: Step }) {
  return (
    <span className="flex flex-wrap items-center gap-2">
      {STEPS.map((label, i) => (
        <span key={label} className="flex items-center gap-2">
          {i > 0 ? (
            <span
              className={[
                "h-px w-5 transition-colors",
                i <= step ? "bg-primary/50" : "bg-primary/20",
              ].join(" ")}
              aria-hidden
            />
          ) : null}
          <span
            className={
              i === step
                ? "font-semibold text-primary"
                : i < step
                  ? "text-foreground/65"
                  : "text-foreground/40"
            }
          >
            {i + 1}. {label}
          </span>
        </span>
      ))}
    </span>
  );
}
