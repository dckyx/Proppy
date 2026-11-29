/**
 * „Mój profil” - rozbudowane okno edycji konta zalogowanego użytkownika,
 * otwierane z menu w prawym górnym rogu.
 *
 * Jeden widok: zdjęcie, imię, nazwisko, telefon, prywatny e-mail oraz sekcja
 * hasła. Zmiana hasła = nowe hasło tymczasowe wysłane na prywatny e-mail i
 * wylogowanie. Zmiana samego prywatnego e-maila (na niego idą resety haseł)
 * wymaga obecnego hasła.
 */
"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Loader2 } from "@/components/crm/icons";
import { useCurrentUser } from "@/components/crm/auth/AuthProvider";
import {
  Avatar,
  Badge,
  buttonClass,
  FormField,
  Modal,
  useToast,
} from "@/components/crm/ui";
import { inputClass } from "@/components/crm/ui/form";
import {
  deleteTeamUserPhoto,
  updateTeamUser,
  uploadTeamUserPhoto,
} from "@/lib/crm/users";

function formatDate(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("pl-PL", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function ProfileDialog({ onClose }: { onClose: () => void }) {
  const { user, refresh, isAdmin, logout } = useCurrentUser();
  const router = useRouter();
  const { success, error } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [saving, setSaving] = useState(false);

  // --- Dane ---
  const [firstName, setFirstName] = useState(user?.first_name ?? "");
  const [lastName, setLastName] = useState(user?.last_name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [position, setPosition] = useState(user?.position ?? "");
  const [personal, setPersonal] = useState(user?.personal_email ?? "");
  const [confirmPw, setConfirmPw] = useState("");
  const [notifyAppts, setNotifyAppts] = useState(
    user?.email_notify_appointments ?? true,
  );
  const [notifyLeads, setNotifyLeads] = useState(
    user?.email_notify_leads ?? true,
  );
  const [file, setFile] = useState<File | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);

  // --- Hasło ---
  const [confirmingPw, setConfirmingPw] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);

  const preview = useMemo(
    () => (file ? URL.createObjectURL(file) : null),
    [file],
  );
  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  if (!user) return null;

  const name =
    [firstName, lastName].filter(Boolean).join(" ").trim() || user.email;
  const photoShown = preview ?? (removePhoto ? null : (user.photo_url ?? null));
  const personalChanged =
    personal.trim().toLowerCase() !== (user.personal_email ?? "");
  const joined = formatDate(user.date_joined);

  const dirty =
    firstName !== (user.first_name ?? "") ||
    lastName !== (user.last_name ?? "") ||
    phone !== (user.phone ?? "") ||
    (isAdmin && position !== (user.position ?? "")) ||
    personalChanged ||
    notifyAppts !== (user.email_notify_appointments ?? true) ||
    notifyLeads !== (user.email_notify_leads ?? true) ||
    file !== null ||
    removePhoto;

  function pickFile(f: File | null) {
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) {
      error("Zbyt duży plik", "Zdjęcie może mieć do 5 MB.");
      return;
    }
    setFile(f);
    setRemovePhoto(false);
  }

  function clearPhoto() {
    setFile(null);
    setRemovePhoto(Boolean(user?.photo_url));
    if (fileRef.current) fileRef.current.value = "";
  }

  async function onSaveData(e?: FormEvent) {
    e?.preventDefault();
    if (!user || !dirty) return;
    if (personalChanged && !confirmPw) {
      error("Potwierdź hasłem", "Zmiana prywatnego e-maila wymaga hasła.");
      return;
    }
    setSaving(true);
    try {
      const body: Parameters<typeof updateTeamUser>[1] = {
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        phone: phone.trim(),
        email_notify_appointments: notifyAppts,
        email_notify_leads: notifyLeads,
      };
      if (isAdmin) body.position = position.trim();
      if (personalChanged) {
        body.personal_email = personal.trim().toLowerCase();
        body.current_password = confirmPw;
      }
      await updateTeamUser(user.id, body);
      if (file) await uploadTeamUserPhoto(user.id, file);
      else if (removePhoto) await deleteTeamUserPhoto(user.id);
      await refresh();
      router.refresh();
      success("Zapisano", "Profil został zaktualizowany.");
      onClose();
    } catch (err) {
      error(
        "Nie zapisano",
        err instanceof Error ? err.message : "Spróbuj ponownie.",
      );
      setSaving(false);
    }
  }

  async function onRequestPasswordChange() {
    setPwError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/crm/auth/request-password-change", {
        method: "POST",
        credentials: "same-origin",
      });
      const data = (await res.json().catch(() => ({}))) as { detail?: string };
      if (!res.ok) {
        setPwError(data.detail ?? "Nie udało się wysłać nowego hasła.");
        setSaving(false);
        return;
      }
      success("Wysłano", "Nowe hasło tymczasowe jest w Twojej skrzynce.");
      await logout();
    } catch {
      setPwError("Brak połączenia z serwerem. Spróbuj ponownie.");
      setSaving(false);
    }
  }

  const spinner = saving ? (
    <Loader2
      size={15}
      strokeWidth={1.75}
      className="animate-spin"
      aria-hidden
    />
  ) : null;

  const footer = (
    <>
      <button
        type="button"
        onClick={onClose}
        disabled={saving}
        className={buttonClass("ghost")}
      >
        Anuluj
      </button>
      <button
        type="submit"
        form="profile-data-form"
        disabled={saving || !dirty}
        className={buttonClass("primary")}
      >
        {spinner}
        Zapisz zmiany
      </button>
    </>
  );

  return (
    <Modal
      size="lg"
      title="Mój profil"
      subtitle={user.email}
      onClose={saving ? () => {} : onClose}
      footer={footer}
    >
      <div className="space-y-5">
        {/* Nagłówek profilu */}
        <div className="flex items-center gap-4">
          <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full">
            <AnimatePresence mode="wait" initial={false}>
              {photoShown ? (
                <motion.img
                  key={photoShown}
                  src={photoShown}
                  alt=""
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="h-full w-full object-cover"
                />
              ) : (
                <motion.div
                  key="initials"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex h-full w-full items-center justify-center [&>span]:h-20 [&>span]:w-20 [&>span]:text-xl"
                >
                  <Avatar name={name} size="lg" />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <div className="min-w-0 space-y-1.5">
            <p className="truncate text-base font-semibold text-foreground">
              {name}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={isAdmin ? "accent" : "neutral"}>
                {isAdmin ? "Administrator" : "Agent"}
              </Badge>
              {joined ? (
                <span className="text-xs text-foreground/50">
                  W zespole od {joined}
                </span>
              ) : null}
            </div>
            {
              <div className="flex flex-wrap gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={saving}
                  className={buttonClass("secondary", "sm")}
                >
                  {photoShown ? "Zmień zdjęcie" : "Dodaj zdjęcie"}
                </button>
                {photoShown ? (
                  <button
                    type="button"
                    onClick={clearPhoto}
                    disabled={saving}
                    className={buttonClass("ghost", "sm")}
                  >
                    Usuń
                  </button>
                ) : null}
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
                />
              </div>
            }
          </div>
        </div>

        <form
          id="profile-data-form"
          onSubmit={(e) => void onSaveData(e)}
          className="space-y-3.5"
        >
          <div className="grid gap-3.5 sm:grid-cols-2">
            <FormField label="Imię">
              <input
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className={inputClass}
                autoComplete="given-name"
              />
            </FormField>
            <FormField label="Nazwisko">
              <input
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className={inputClass}
                autoComplete="family-name"
              />
            </FormField>
            <FormField label="Telefon">
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={inputClass}
                inputMode="tel"
                autoComplete="tel"
              />
            </FormField>
            {isAdmin ? (
              <FormField
                label="Stanowisko"
                hint="Widoczne na stronie „Nasz zespół”."
              >
                <input
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  className={inputClass}
                  maxLength={120}
                  placeholder="np. Dyrektor biura"
                />
              </FormField>
            ) : null}
            <FormField
              label="Login (adres biura)"
              hint="Zmienia go administrator."
            >
              <input
                value={user.email}
                disabled
                className={`${inputClass} bg-foreground/5 text-foreground/55`}
              />
            </FormField>
          </div>
          <FormField
            label="Prywatny e-mail"
            hint="Na ten adres trafiają dane logowania i przypomnienie hasła."
          >
            <input
              type="email"
              value={personal}
              onChange={(e) => setPersonal(e.target.value)}
              className={inputClass}
              autoComplete="email"
            />
          </FormField>
          {personalChanged ? (
            <FormField
              label="Potwierdź hasłem"
              hint="Zmiana prywatnego e-maila wymaga Twojego obecnego hasła."
            >
              <input
                type="password"
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                className={inputClass}
                autoComplete="current-password"
              />
            </FormField>
          ) : null}
        </form>

        <section className="space-y-3 rounded-md border border-primary/10 bg-primary/[0.03] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-foreground/45">
            Powiadomienia e-mail
          </p>
          <p className="text-sm text-foreground/70">
            Wiadomości trafiają na prywatny e-mail z profilu. Powiadomienia w
            aplikacji (dzwonek) działają zawsze.
          </p>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={notifyAppts}
              onChange={(e) => setNotifyAppts(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              Spotkania: nowe, zmiana terminu i przypomnienie godzinę przed
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={notifyLeads}
              onChange={(e) => setNotifyLeads(e.target.checked)}
              className="mt-0.5"
            />
            <span>Nowe zapytania o oferty ze strony biura</span>
          </label>
          {dirty ? (
            <p className="text-[11px] text-foreground/45">
              Zapisz zmiany przyciskiem w formularzu powyżej.
            </p>
          ) : null}
        </section>

        <section className="space-y-3 rounded-md border border-primary/10 bg-primary/[0.03] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-foreground/45">
            Hasło
          </p>
          {user.personal_email ? (
            <p className="text-sm text-foreground/70">
              Zmiana hasła polega na wysłaniu nowego hasła tymczasowego na{" "}
              <span className="font-medium text-foreground">
                {user.personal_email}
              </span>
              . Po wysłaniu zostaniesz wylogowany i zalogujesz się nowym hasłem
              tymczasowym, a następnie ustawisz własne.
            </p>
          ) : (
            <p className="text-sm text-foreground/70">
              Aby zmienić hasło, uzupełnij i zapisz prywatny e-mail - tam
              wyślemy nowe hasło tymczasowe.
            </p>
          )}
          {pwError ? (
            <p
              role="alert"
              className="rounded-agency bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300"
            >
              {pwError}
            </p>
          ) : null}
          {confirmingPw ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void onRequestPasswordChange()}
                disabled={saving}
                className={buttonClass("danger", "sm")}
              >
                {spinner}
                Tak, wyślij i wyloguj mnie
              </button>
              <button
                type="button"
                onClick={() => setConfirmingPw(false)}
                disabled={saving}
                className={buttonClass("ghost", "sm")}
              >
                Anuluj
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingPw(true)}
              disabled={saving || !user.personal_email || dirty}
              className={buttonClass("secondary", "sm")}
            >
              Zmień hasło
            </button>
          )}
          {dirty && user.personal_email ? (
            <p className="text-[11px] text-foreground/45">
              Najpierw zapisz zmiany w profilu.
            </p>
          ) : null}
        </section>
      </div>
    </Modal>
  );
}
