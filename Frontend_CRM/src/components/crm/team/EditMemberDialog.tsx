/**
 * Okno edycji profilu członka zespołu.
 *
 * Wszystkie zmiany (dane, zdjęcie, rola, aktywność konta) są zbierane w oknie
 * i zapisywane jednym przyciskiem. Zdjęcie widać od razu jako podgląd, ale na
 * serwer trafia dopiero po zapisie. Agent edytuje tylko siebie i bez ustawień
 * administracyjnych; administrator widzi też rolę, status i usunięcie konta.
 */
"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Loader2, Trash2 } from "@/components/crm/icons";
import {
  Avatar,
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
  type TeamUser,
} from "@/lib/crm/users";
import { useCurrentUser } from "@/components/crm/auth/AuthProvider";
import { isOwner } from "@/lib/auth/types";


type Props = {
  user: TeamUser;
  /** Czy zalogowany użytkownik jest administratorem. */
  admin: boolean;
  /** Czy edytowane konto należy do zalogowanego użytkownika. */
  self: boolean;
  onClose: () => void;
  onSaved: () => void;
  /** Przejście do procesu usuwania konta (tylko administrator). */
  onRemove?: () => void;
};

export function EditMemberDialog({
  user,
  admin,
  self,
  onClose,
  onSaved,
  onRemove,
}: Props) {
  const { success, error } = useToast();
  const { user: me } = useCurrentUser();
  const owner = isOwner(me);
  // Uprawnieniami administratorów zarządza wyłącznie właściciel biura.
  const accessLocked = user.role === "admin" && !owner;
  const fileRef = useRef<HTMLInputElement>(null);

  const [firstName, setFirstName] = useState(user.first_name || "");
  const [lastName, setLastName] = useState(user.last_name || "");
  const [phone, setPhone] = useState(user.phone || "");
  const [position, setPosition] = useState(user.position || "");
  const [active, setActive] = useState(user.is_active !== false);
  const [file, setFile] = useState<File | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [saving, setSaving] = useState(false);

  // Podgląd wybranego zdjęcia; adres zwalniamy przy zmianie i zamknięciu.
  const preview = useMemo(
    () => (file ? URL.createObjectURL(file) : null),
    [file],
  );
  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const name =
    [firstName, lastName].filter(Boolean).join(" ").trim() || user.email;
  const photoShown = preview ?? (removePhoto ? null : (user.photo_url ?? null));

  const dirty = useMemo(
    () =>
      firstName !== (user.first_name || "") ||
      lastName !== (user.last_name || "") ||
      phone !== (user.phone || "") ||
      position !== (user.position || "") ||
      active !== (user.is_active !== false) ||
      file !== null ||
      removePhoto,
    [
      firstName,
      lastName,
      phone,
      position,
      active,
      file,
      removePhoto,
      user,
    ],
  );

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
    setRemovePhoto(Boolean(user.photo_url));
    if (fileRef.current) fileRef.current.value = "";
  }

  async function onSubmit(e?: FormEvent) {
    e?.preventDefault();
    if (!dirty) return onClose();
    setSaving(true);
    try {
      const body: Parameters<typeof updateTeamUser>[1] = {
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        phone: phone.trim(),
      };
      if (admin) body.position = position.trim();
      if (admin && !self && !accessLocked) {
        if (active !== (user.is_active !== false)) body.is_active = active;
      }
      await updateTeamUser(user.id, body);
      if (file) await uploadTeamUserPhoto(user.id, file);
      else if (removePhoto) await deleteTeamUserPhoto(user.id);
      success("Zapisano", "Profil został zaktualizowany.");
      onSaved();
    } catch (err) {
      error(
        "Nie zapisano",
        err instanceof Error ? err.message : "Spróbuj ponownie.",
      );
      setSaving(false);
    }
  }

  const footer = (
    <>
      {admin && !self && onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          disabled={saving}
          className={`${buttonClass("danger")} mr-auto`}
        >
          <Trash2 size={15} strokeWidth={1.75} aria-hidden />
          Usuń konto
        </button>
      ) : null}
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
        form="edit-member-form"
        disabled={saving || !dirty}
        className={buttonClass("primary")}
      >
        {saving ? (
          <Loader2
            size={15}
            strokeWidth={1.75}
            className="animate-spin"
            aria-hidden
          />
        ) : null}
        Zapisz zmiany
      </button>
    </>
  );

  return (
    <Modal
      size="lg"
      title={self ? "Twój profil" : "Edycja profilu"}
      subtitle={user.email}
      onClose={saving ? () => {} : onClose}
      footer={footer}
    >
      <form
        id="edit-member-form"
        onSubmit={(e) => void onSubmit(e)}
        className="space-y-6"
      >
        {/* Zdjęcie */}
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
            <p className="truncate text-sm font-semibold text-foreground">
              {name}
            </p>
            <div className="flex flex-wrap gap-2">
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
            </div>
            <p className="text-[11px] text-foreground/45">
              JPG, PNG, WebP lub GIF, do 5 MB. Zdjęcie zapisze się razem ze
              zmianami.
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

        {/* Dane */}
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
          {admin ? (
            <FormField
              label="Stanowisko"
              hint="Widoczne na stronie „Nasz zespół”."
            >
              <input
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                className={inputClass}
                maxLength={120}
                placeholder="np. Starszy agent nieruchomości"
              />
            </FormField>
          ) : null}
          <FormField label="E-mail">
            <input
              value={user.email}
              disabled
              className={`${inputClass} bg-foreground/5 text-foreground/55`}
            />
          </FormField>
        </div>

        {/* Ustawienia konta (administrator) */}
        {admin ? (
          <div className="space-y-3 rounded-md border border-primary/10 bg-primary/[0.03] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-foreground/45">
              Konto
            </p>
            {self ? (
              <p className="text-xs text-foreground/55">
                Własnej roli ani statusu nie można zmienić. Zrobi to inny
                administrator.
              </p>
            ) : accessLocked ? (
              <p className="text-xs text-foreground/55">
                Rolę i status administratora zmienia tylko właściciel biura.
              </p>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <span className="text-xs font-medium text-foreground/65">
                    Rola: {user.role === "admin" ? "Administrator" : "Agent"}
                  </span>
                  <p className="text-xs text-foreground/50">
                    Uprawnienia nadaje superadmin w panelu platformy.
                  </p>
                </div>
                <label className="flex cursor-pointer items-center gap-3 text-sm text-foreground/75">
                  <span
                    className={[
                      "relative h-6 w-11 rounded-full transition-colors",
                      active ? "bg-primary" : "bg-foreground/20",
                    ].join(" ")}
                  >
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={(e) => setActive(e.target.checked)}
                      className="peer sr-only"
                    />
                    <motion.span
                      aria-hidden
                      className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow"
                      animate={{ left: active ? 22 : 2 }}
                      transition={{
                        type: "spring",
                        stiffness: 500,
                        damping: 32,
                      }}
                    />
                  </span>
                  {active ? "Konto aktywne" : "Konto nieaktywne"}
                </label>
              </div>
            )}
            <p className="text-[11px] text-foreground/45">
              Login: {user.username || "-"}
            </p>
          </div>
        ) : null}
      </form>
    </Modal>
  );
}
