/**
 * Ręczne dodanie leada, np. gdy klient zadzwonił do biura albo wszedł z ulicy.
 * Lead trafia do skrzynki jak zgłoszenie ze strony (status „Nowy”).
 */
"use client";

import { useState } from "react";
import { Loader2, Plus } from "@/components/crm/icons";
import { PropertyPicker } from "@/components/crm/properties/PropertyPicker";
import {
  buttonClass,
  FormField,
  inputClass,
  Modal,
  useToast,
} from "@/components/crm/ui";
import { createLead, type CrmLead } from "@/lib/crm/leads";
import type { LeadSource } from "@/types/crm";

const SOURCES: { value: LeadSource; label: string }[] = [
  { value: "phone", label: "Telefon" },
  { value: "office", label: "Wizyta w biurze" },
  { value: "other", label: "Inne" },
];

export function LeadCreateDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (lead: CrmLead) => void;
}) {
  const { success, error } = useToast();
  const [property, setProperty] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [source, setSource] = useState<LeadSource>("phone");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function save() {
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = "Podaj imię i nazwisko.";
    if (!phone.trim() && !email.trim())
      next.phone = "Podaj telefon lub e-mail.";
    if (!property) next.property = "Wybierz ofertę, której dotyczy zapytanie.";
    setErrors(next);
    if (Object.keys(next).length > 0 || !property) return;

    setSaving(true);
    try {
      const lead = await createLead({
        property,
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        message: message.trim(),
        source,
      });
      success("Dodano lead", "Lead jest w skrzynce ze statusem „Nowy”.");
      onCreated(lead);
    } catch (e) {
      error(
        "Nie zapisano",
        e instanceof Error ? e.message : "Spróbuj ponownie.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title="Nowy lead"
      subtitle="Zapytanie przyjęte poza stroną biura, np. telefon od klienta."
      onClose={onClose}
      footer={
        <>
          <span />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className={buttonClass("ghost")}
            >
              Anuluj
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void save()}
              className={buttonClass("primary")}
            >
              {saving ? (
                <Loader2
                  size={16}
                  strokeWidth={1.75}
                  className="animate-spin"
                  aria-hidden
                />
              ) : (
                <Plus size={16} strokeWidth={1.75} aria-hidden />
              )}
              Dodaj lead
            </button>
          </div>
        </>
      }
    >
      <FormField label="Imię i nazwisko *" error={errors.name}>
        <input
          value={name}
          autoFocus
          onChange={(e) => setName(e.target.value)}
          className={inputClass}
        />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Telefon" error={errors.phone}>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className={inputClass}
          />
        </FormField>
        <FormField label="E-mail">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
          />
        </FormField>
      </div>
      <PropertyPicker
        label="Oferta *"
        value={property}
        onChange={(id) => setProperty(id)}
        error={errors.property}
        clearable
      />
      <FormField label="Skąd zapytanie">
        <select
          value={source}
          onChange={(e) => setSource(e.target.value as LeadSource)}
          className={inputClass}
        >
          {SOURCES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </FormField>
      <FormField label="Notatka z rozmowy">
        <textarea
          value={message}
          rows={3}
          onChange={(e) => setMessage(e.target.value)}
          className={inputClass}
          placeholder="Czego szuka, budżet, kiedy oddzwonić…"
        />
      </FormField>
    </Modal>
  );
}
