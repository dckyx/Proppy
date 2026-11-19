/**
 * Wybór właściciela oferty: istniejący klient albo szybkie dodanie sprzedawcy.
 */
"use client";

import { useState } from "react";
import { ClientPicker } from "@/components/crm/clients/ClientSearchInput";
import { Loader2, UserPlus } from "@/components/crm/icons";
import { createClient } from "@/lib/crm/clients";
import { CrmApiError } from "@/lib/crm/http";
import { checkboxClass, inputClass, useToast } from "@/components/crm/ui";

type Mode = "existing" | "new";

type OwnerPickerProps = {
  value: number | null;
  onChange: (ownerId: number | null) => void;
  disabled?: boolean;
  /** Opcjonalny podpis nad polem. */
  label?: string;
};

export function OwnerPicker({
  value,
  onChange,
  disabled = false,
  label = "Właściciel oferty",
}: OwnerPickerProps) {
  const { error, success } = useToast();
  const [mode, setMode] = useState<Mode>("existing");
  const [onlySellers, setOnlySellers] = useState(true);
  const [creating, setCreating] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  async function createOwner() {
    if (!firstName.trim() || !lastName.trim()) {
      error("Uzupełnij dane", "Imię i nazwisko są wymagane.");
      return;
    }
    setCreating(true);
    try {
      const created = await createClient({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        is_buyer: false,
        is_seller: true,
        status: "active",
        notes: "",
      });
      onChange(created.id);
      setMode("existing");
      setFirstName("");
      setLastName("");
      setEmail("");
      setPhone("");
      success(
        "Dodano właściciela",
        `${created.first_name} ${created.last_name}`,
      );
    } catch (e) {
      error(
        "Nie utworzono klienta",
        e instanceof CrmApiError
          ? e.message
          : e instanceof Error
            ? e.message
            : "Błąd API",
      );
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-3 rounded-agency border border-primary/10 bg-background p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-primary">{label}</p>
        <div className="flex rounded-md border border-primary/15 p-0.5 text-xs">
          <button
            type="button"
            disabled={disabled}
            onClick={() => setMode("existing")}
            className={[
              "rounded px-2.5 py-1 font-medium transition",
              mode === "existing"
                ? "bg-primary text-background"
                : "text-foreground/60 hover:text-primary",
            ].join(" ")}
          >
            Z listy
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => setMode("new")}
            className={[
              "rounded px-2.5 py-1 font-medium transition",
              mode === "new"
                ? "bg-primary text-background"
                : "text-foreground/60 hover:text-primary",
            ].join(" ")}
          >
            Nowy właściciel
          </button>
        </div>
      </div>

      {mode === "existing" ? (
        <div className="space-y-2">
          <ClientPicker
            label="Klient"
            value={value}
            onChange={(id) => onChange(id)}
            role={onlySellers ? "seller" : undefined}
            placeholder="Imię, nazwisko, e-mail lub telefon…"
            disabled={disabled}
            hint={
              value
                ? undefined
                : "Bez wyboru system przypisze tymczasowego właściciela agenta."
            }
          />
          <label className="flex items-center gap-2 text-xs text-foreground/70">
            <input
              type="checkbox"
              className={checkboxClass}
              checked={onlySellers}
              disabled={disabled}
              onChange={(e) => setOnlySellers(e.target.checked)}
            />
            Podpowiadaj tylko sprzedających
          </label>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-foreground/55">
            Dodaj nowego klienta jako sprzedającego i od razu przypisz go do
            oferty.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-foreground/60">
              Imię *
              <input
                value={firstName}
                disabled={disabled || creating}
                onChange={(e) => setFirstName(e.target.value)}
                className={inputClass}
              />
            </label>
            <label className="text-xs text-foreground/60">
              Nazwisko *
              <input
                value={lastName}
                disabled={disabled || creating}
                onChange={(e) => setLastName(e.target.value)}
                className={inputClass}
              />
            </label>
            <label className="text-xs text-foreground/60">
              E-mail
              <input
                type="email"
                value={email}
                disabled={disabled || creating}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
              />
            </label>
            <label className="text-xs text-foreground/60">
              Telefon
              <input
                value={phone}
                disabled={disabled || creating}
                onChange={(e) => setPhone(e.target.value)}
                className={inputClass}
              />
            </label>
          </div>
          <button
            type="button"
            disabled={disabled || creating}
            onClick={() => void createOwner()}
            className="inline-flex items-center gap-1.5 rounded-agency bg-primary px-3.5 py-2 text-sm font-medium text-background transition hover:opacity-90 disabled:opacity-40"
          >
            {creating ? (
              <Loader2
                size={14}
                strokeWidth={1.75}
                className="animate-spin"
                aria-hidden
              />
            ) : (
              <UserPlus size={14} strokeWidth={1.75} aria-hidden />
            )}
            {creating ? "Dodawanie…" : "Dodaj i wybierz"}
          </button>
        </div>
      )}
    </div>
  );
}
