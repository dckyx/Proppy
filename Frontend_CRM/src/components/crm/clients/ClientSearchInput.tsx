/**
 * Wybór klienta z wyszukiwarką (imię, nazwisko, e-mail, telefon).
 *
 * `ClientSearchInput` pracuje na obiekcie klienta, `ClientPicker` — na samym id
 * (formularze); nazwę wybranej osoby dociąga sam.
 */
"use client";

import { useEffect, useState } from "react";
import {
  Avatar,
  SearchPicker,
  type SearchPickerProps,
} from "@/components/crm/ui";
import { getClient } from "@/lib/crm/clients";
import { listClients, type CrmClientOption } from "@/lib/crm/properties";

/** Minimalne dane klienta potrzebne do wyświetlenia wybranej osoby. */
export type SelectedClient = Pick<
  CrmClientOption,
  "id" | "first_name" | "last_name"
> & {
  email?: string | null;
  phone?: string | null;
};

type PickerPassThrough = Pick<
  SearchPickerProps<SelectedClient>,
  | "label"
  | "placeholder"
  | "hint"
  | "error"
  | "disabled"
  | "autoFocus"
  | "className"
  | "footer"
  | "clearable"
>;

type ClientSearchInputProps = PickerPassThrough & {
  selected: SelectedClient | null;
  onSelect: (client: SelectedClient | null) => void;
  /** Ogranicz podpowiedzi do kupujących albo sprzedających. */
  role?: "buyer" | "seller";
};

const fullName = (c: SelectedClient) => `${c.first_name} ${c.last_name}`.trim();

export function ClientSearchInput({
  selected,
  onSelect,
  role,
  label = "Klient",
  placeholder = "Wpisz imię lub nazwisko…",
  ...rest
}: ClientSearchInputProps) {
  return (
    <SearchPicker<SelectedClient>
      {...rest}
      label={label}
      placeholder={placeholder}
      value={selected}
      onChange={onSelect}
      searchKey={role}
      search={async (q) =>
        (await listClients({ q: q || undefined, role })).results
      }
      getKey={(c) => c.id}
      getLabel={fullName}
      getDescription={(c) => [c.email, c.phone].filter(Boolean).join(" · ")}
      renderLeading={(c) => <Avatar name={fullName(c)} size="sm" />}
      emptyText={(q) =>
        q ? `Nie znaleziono klienta „${q}”.` : "Brak klientów do wyświetlenia."
      }
      failedText="Nie udało się pobrać klientów."
    />
  );
}

type ClientPickerProps = Omit<
  ClientSearchInputProps,
  "selected" | "onSelect"
> & {
  value: number | null;
  onChange: (id: number | null, client: SelectedClient | null) => void;
};

export function ClientPicker({ value, onChange, ...rest }: ClientPickerProps) {
  const [selected, setSelected] = useState<SelectedClient | null>(null);
  const current = value != null && selected?.id === value ? selected : null;

  useEffect(() => {
    if (value == null || selected?.id === value) return;
    let cancelled = false;
    getClient(value)
      .then((c) => !cancelled && setSelected(c))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [value, selected?.id]);

  return (
    <ClientSearchInput
      {...rest}
      selected={current}
      onSelect={(c) => {
        setSelected(c);
        onChange(c?.id ?? null, c);
      }}
    />
  );
}
