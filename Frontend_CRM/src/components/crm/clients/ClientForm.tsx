/** Formularz danych klienta (imię, role, status, agent, notatki) */
"use client";

import type { ReactNode } from "react";
import { Building2, ShoppingBag, User } from "@/components/crm/icons";
import { inputClass } from "@/components/crm/ui/form";
import { AgentPicker } from "@/components/crm/team/AgentPicker";
import type { CrmAgentOption } from "@/lib/crm/clients";
import { CLIENT_STATUS_LABELS } from "@/lib/crm/client-labels";
import { clientFormSchema } from "@/schemas/client";
import type { ClientStatus } from "@/types";

export type ClientFormState = {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  address_city: string;
  address_postal_code: string;
  address_street: string;
  address_house_number: string;
  is_buyer: boolean;
  is_seller: boolean;
  status: ClientStatus;
  assigned_agent: number | null;
  notes: string;
};

type ClientFormProps = {
  value: ClientFormState;
  onChange: (next: ClientFormState) => void;
  agents: CrmAgentOption[];
  errors?: ClientFormErrors;
  disabled?: boolean;
  roleFooter?: ReactNode;
  singleRole?: boolean;
};

export function emptyClientForm(
  defaults?: Partial<ClientFormState>,
): ClientFormState {
  return {
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    address_city: "",
    address_postal_code: "",
    address_street: "",
    address_house_number: "",
    is_buyer: true,
    is_seller: false,
    status: "lead",
    assigned_agent: null,
    notes: "",
    ...defaults,
  };
}

export type ClientFormErrors = Partial<Record<keyof ClientFormState, string>>;

/** 00001 -> 00-001 (taka sama normalizacja jak w API) */
function normalizePostalCode(code: string): string {
  return /^\d{5}$/.test(code) ? `${code.slice(0, 2)}-${code.slice(2)}` : code;
}

/**
 * Maska kodu pocztowego podczas wpisywania: dwie cyfry, myślnik (wpisany albo dopisany
 * przy trzeciej cyfrze) i trzy cyfry. Przy kasowaniu nic nie jest dopisywane na siłę.
 */
export function formatPostalInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 5);
  if (digits.length <= 2) {
    return digits.length === 2 && raw.includes("-") ? `${digits}-` : digits;
  }
  return `${digits.slice(0, 2)}-${digits.slice(2)}`;
}

/** Sprawdza formularz i zwraca dane dla API (albo błędy pól) */
export function parseClientForm(
  form: ClientFormState,
):
  | { body: ClientFormState; errors: null }
  | { body: null; errors: ClientFormErrors } {
  const parsed = clientFormSchema.safeParse({
    ...form,
    email: form.email || "",
  });
  if (!parsed.success) {
    const errors: ClientFormErrors = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as keyof ClientFormState;
      if (key && !errors[key]) errors[key] = issue.message;
    }
    return { body: null, errors };
  }
  const d = parsed.data;
  return {
    errors: null,
    body: {
      first_name: d.first_name,
      last_name: d.last_name,
      email: d.email || "",
      phone: d.phone || "",
      address_city: d.address_city || "",
      address_postal_code: normalizePostalCode(d.address_postal_code || ""),
      address_street: d.address_street || "",
      address_house_number: d.address_house_number || "",
      is_buyer: d.is_buyer,
      is_seller: d.is_seller,
      status: d.status,
      assigned_agent: d.assigned_agent ?? null,
      notes: d.notes || "",
    },
  };
}

const field =
  "mt-1 w-full rounded-md border border-primary/15 bg-background px-3 py-2 text-sm outline-none transition focus:border-primary/40 disabled:opacity-60";

export function ClientForm({
  value,
  onChange,
  agents,
  errors = {},
  disabled = false,
  roleFooter,
  singleRole = false,
}: ClientFormProps) {
  const patch = (partial: Partial<ClientFormState>) =>
    onChange({ ...value, ...partial });
  const toggleBuyer = () =>
    patch(
      singleRole
        ? { is_buyer: true, is_seller: false }
        : { is_buyer: !value.is_buyer },
    );
  const toggleSeller = () =>
    patch(
      singleRole
        ? { is_buyer: false, is_seller: true }
        : { is_seller: !value.is_seller },
    );

  return (
    <div className="space-y-5 rounded-agency border border-primary/10 bg-background p-4 shadow-sm sm:p-5">
      <div>
        <h2 className="flex items-center gap-2 text-sm font-semibold text-primary">
          <User size={16} strokeWidth={1.75} aria-hidden />
          Dane kontaktowe
        </h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <label className="text-xs text-foreground/60">
            Imię *
            <input
              className={field}
              value={value.first_name}
              disabled={disabled}
              autoComplete="given-name"
              onChange={(e) => patch({ first_name: e.target.value })}
            />
            {errors.first_name ? (
              <span className="mt-1 block text-xs text-red-600">
                {errors.first_name}
              </span>
            ) : null}
          </label>
          <label className="text-xs text-foreground/60">
            Nazwisko *
            <input
              className={field}
              value={value.last_name}
              disabled={disabled}
              autoComplete="family-name"
              onChange={(e) => patch({ last_name: e.target.value })}
            />
            {errors.last_name ? (
              <span className="mt-1 block text-xs text-red-600">
                {errors.last_name}
              </span>
            ) : null}
          </label>
          <label className="text-xs text-foreground/60">
            E-mail
            <input
              type="email"
              className={field}
              value={value.email}
              disabled={disabled}
              autoComplete="email"
              onChange={(e) => patch({ email: e.target.value })}
            />
            {errors.email ? (
              <span className="mt-1 block text-xs text-red-600">
                {errors.email}
              </span>
            ) : null}
          </label>
          <label className="text-xs text-foreground/60">
            Telefon
            <input
              className={field}
              value={value.phone}
              disabled={disabled}
              autoComplete="tel"
              onChange={(e) => patch({ phone: e.target.value })}
            />
          </label>
          <div className="grid gap-4 sm:col-span-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <label className="text-xs text-foreground/60">
              Kod pocztowy
              <input
                className={inputClass}
                value={value.address_postal_code}
                disabled={disabled}
                maxLength={10}
                inputMode="numeric"
                autoComplete="postal-code"
                placeholder="00-000"
                onChange={(e) =>
                  patch({ address_postal_code: formatPostalInput(e.target.value) })
                }
              />
              {errors.address_postal_code ? (
                <span className="mt-1 block text-xs text-red-600">
                  {errors.address_postal_code}
                </span>
              ) : null}
            </label>
            <label className="text-xs text-foreground/60">
              Miasto
              <input
                className={inputClass}
                value={value.address_city}
                disabled={disabled}
                maxLength={100}
                autoComplete="address-level2"
                onChange={(e) => patch({ address_city: e.target.value })}
              />
              {errors.address_city ? (
                <span className="mt-1 block text-xs text-red-600">
                  {errors.address_city}
                </span>
              ) : null}
            </label>
          </div>
          <div className="grid gap-4 sm:col-span-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <label className="text-xs text-foreground/60">
              Ulica
              <input
                className={inputClass}
                value={value.address_street}
                disabled={disabled}
                maxLength={150}
                autoComplete="address-line1"
                onChange={(e) => patch({ address_street: e.target.value })}
              />
              {errors.address_street ? (
                <span className="mt-1 block text-xs text-red-600">
                  {errors.address_street}
                </span>
              ) : null}
            </label>
            <label className="text-xs text-foreground/60">
              Numer domu
              <input
                className={inputClass}
                value={value.address_house_number}
                disabled={disabled}
                maxLength={20}
                placeholder="np. 12A lub 12/4"
                onChange={(e) => patch({ address_house_number: e.target.value })}
              />
              {errors.address_house_number ? (
                <span className="mt-1 block text-xs text-red-600">
                  {errors.address_house_number}
                </span>
              ) : null}
            </label>
          </div>
        </div>
      </div>

      <div>
        <h2 className="text-sm font-semibold text-primary">Rola</h2>
        <p className="mt-1 text-xs text-foreground/50">
          {singleRole
            ? "Wybierz, z jaką umową przychodzi klient. Kolejną umowę (sprzedaży lub kupna) dodasz później w jego profilu."
            : "Matching wymaga roli kupującego. Sprzedający może być właścicielem oferty."}
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            disabled={disabled}
            onClick={toggleBuyer}
            aria-pressed={value.is_buyer}
            className={[
              "flex items-start gap-3 rounded-agency border px-3 py-3 text-left transition",
              value.is_buyer
                ? "border-primary/35 bg-primary/[0.06] text-primary"
                : "border-primary/12 bg-background text-foreground/70 hover:border-primary/25",
              disabled ? "opacity-60" : "",
            ].join(" ")}
          >
            <span
              className={[
                "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md",
                value.is_buyer ? "bg-primary/12" : "bg-primary/5",
              ].join(" ")}
            >
              <ShoppingBag size={16} strokeWidth={1.75} aria-hidden />
            </span>
            <span>
              <span className="block text-sm font-medium">Kupujący</span>
              <span className="mt-0.5 block text-xs text-foreground/50">
                Wymagania i dopasowania ofert
              </span>
            </span>
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={toggleSeller}
            aria-pressed={value.is_seller}
            className={[
              "flex items-start gap-3 rounded-agency border px-3 py-3 text-left transition",
              value.is_seller
                ? "border-primary/35 bg-primary/[0.06] text-primary"
                : "border-primary/12 bg-background text-foreground/70 hover:border-primary/25",
              disabled ? "opacity-60" : "",
            ].join(" ")}
          >
            <span
              className={[
                "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md",
                value.is_seller ? "bg-primary/12" : "bg-primary/5",
              ].join(" ")}
            >
              <Building2 size={16} strokeWidth={1.75} aria-hidden />
            </span>
            <span>
              <span className="block text-sm font-medium">Sprzedający</span>
              <span className="mt-0.5 block text-xs text-foreground/50">
                Właściciel oferty w CRM
              </span>
            </span>
          </button>
        </div>
        {errors.is_buyer ? (
          <span className="mt-2 block text-xs text-red-600">
            {errors.is_buyer}
          </span>
        ) : null}
        {roleFooter ? (
          <div className="mt-4 border-t border-primary/8 pt-4">
            {roleFooter}
          </div>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-xs text-foreground/60">
          Status
          <select
            className={field}
            value={value.status}
            disabled={disabled}
            onChange={(e) => patch({ status: e.target.value as ClientStatus })}
          >
            {(Object.keys(CLIENT_STATUS_LABELS) as ClientStatus[]).map((s) => (
              <option key={s} value={s}>
                {CLIENT_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </label>
        <AgentPicker
          label="Przypisany agent"
          agents={agents}
          value={value.assigned_agent}
          onChange={(id) => patch({ assigned_agent: id })}
          disabled={disabled}
        />
      </div>

      <label className="block text-xs text-foreground/60">
        Notatki
        <textarea
          className={`${field} min-h-[5rem]`}
          value={value.notes}
          disabled={disabled}
          onChange={(e) => patch({ notes: e.target.value })}
        />
      </label>
    </div>
  );
}
