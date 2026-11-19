/**
 * Karta właściciela oferty: podgląd danych + zmiana przez wyszukiwarkę klienta.
 */
"use client";

import { useState } from "react";
import Link from "next/link";
import { ClientSearchInput } from "@/components/crm/clients/ClientSearchInput";
import { Mail, Pencil, Phone, User, X } from "@/components/crm/icons";
import { SectionCard, buttonClass } from "@/components/crm/ui";

export type OwnerInfo = {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
};

type Props = {
  owner: OwnerInfo | null;
  disabled?: boolean;
  onChange?: (owner: OwnerInfo) => void;
};

export function OwnerReadonlyCard({
  owner,
  disabled = false,
  onChange,
}: Props) {
  const [editing, setEditing] = useState(false);

  const fullName = owner ? `${owner.first_name} ${owner.last_name}`.trim() : "";
  const canEdit = Boolean(onChange) && !disabled;

  return (
    <SectionCard
      title="Właściciel"
      subtitle="Klient, którego dotyczy umowa sprzedaży tej oferty."
      action={
        canEdit ? (
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className={buttonClass("secondary", "sm")}
          >
            {editing ? (
              <X size={13} strokeWidth={1.75} aria-hidden />
            ) : (
              <Pencil size={13} strokeWidth={1.75} aria-hidden />
            )}
            {editing ? "Anuluj" : "Zmień"}
          </button>
        ) : null
      }
    >
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <User size={18} strokeWidth={1.75} aria-hidden />
        </span>
        <div className="min-w-0">
          {owner ? (
            <Link
              href={`/crm/clients/${owner.id}`}
              className="text-base font-semibold text-primary hover:underline"
            >
              {fullName || `Klient #${owner.id}`}
            </Link>
          ) : (
            <p className="text-base font-semibold text-foreground/60">
              Nie przypisano
            </p>
          )}
        </div>
      </div>

      {owner && !editing ? (
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 border-t border-primary/8 pt-3 text-xs text-foreground/65">
          <span className="inline-flex items-center gap-1.5">
            <Mail size={13} className="text-foreground/40" aria-hidden />
            {owner.email || "Brak e-maila"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Phone size={13} className="text-foreground/40" aria-hidden />
            {owner.phone || "Brak telefonu"}
          </span>
        </div>
      ) : null}

      {editing ? (
        <div className="mt-4 border-t border-primary/10 pt-3">
          <ClientSearchInput
            autoFocus
            selected={null}
            label="Wyszukaj nowego właściciela"
            placeholder="Imię lub nazwisko klienta…"
            onSelect={(client) => {
              if (!client) return;
              onChange?.({
                id: client.id,
                first_name: client.first_name,
                last_name: client.last_name,
                email: client.email ?? "",
                phone: client.phone ?? "",
              });
              setEditing(false);
            }}
          />
        </div>
      ) : null}
    </SectionCard>
  );
}
