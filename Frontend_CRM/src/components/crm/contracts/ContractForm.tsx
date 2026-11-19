/**
 * Formularz umowy pośrednictwa (create / edit).
 *
 * Umowa sprzedającego dotyczy jednej nieruchomości, umowa kupującego jest ogólna —
 * dlatego pole „Nieruchomość” pojawia się tylko dla roli sprzedającego.
 */
"use client";

import { ClientPicker } from "@/components/crm/clients/ClientSearchInput";
import { FileText } from "@/components/crm/icons";
import { PropertyPicker } from "@/components/crm/properties/PropertyPicker";
import { AgentPicker } from "@/components/crm/team/AgentPicker";
import { FormField, inputClass } from "@/components/crm/ui";
import type { CrmAgentOption } from "@/lib/crm/clients";
import {
  COMMISSION_TYPE_LABELS,
  CONTRACT_CLIENT_ROLE_LABELS,
  CONTRACT_TYPE_LABELS,
} from "@/lib/crm/contract-labels";
import type {
  CommissionType,
  ContractClientRole,
  ContractType,
} from "@/types/crm";

export type ContractFormState = {
  client: string;
  property: string;
  agent: string;
  contract_type: ContractType;
  client_role: ContractClientRole;
  commission_type: CommissionType;
  commission_value: string;
  start_date: string;
  end_date: string;
  /** Nowy plik do wgrania po zapisaniu umowy. */
  file: File | null;
};

export type ContractFormErrors = Partial<
  Record<keyof ContractFormState, string>
>;

type ContractFormProps = {
  value: ContractFormState;
  onChange: (next: ContractFormState) => void;
  /** Wybór klienta w formularzu; bez tego klient jest z góry ustalony (np. profil klienta). */
  selectClient?: boolean;
  /** Lista agentów; pominięta — umowę zawiera bieżący użytkownik. */
  agents?: CrmAgentOption[];
  /** Role, które można wybrać (np. tylko te, które klient faktycznie ma). */
  roles?: ContractClientRole[];
  /** Nazwa pliku już dołączonego do umowy. */
  currentFileName?: string;
  errors?: ContractFormErrors;
  disabled?: boolean;
};

const ALL_ROLES: ContractClientRole[] = ["seller", "buyer"];

export function emptyContractForm(
  defaults?: Partial<ContractFormState>,
): ContractFormState {
  const today = new Date().toISOString().slice(0, 10);
  return {
    client: "",
    property: "",
    agent: "",
    contract_type: "exclusive",
    client_role: "seller",
    commission_type: "percent",
    commission_value: "2.5",
    start_date: today,
    end_date: "",
    file: null,
    ...defaults,
  };
}

export function ContractForm({
  value,
  onChange,
  selectClient = false,
  agents,
  roles = ALL_ROLES,
  currentFileName,
  errors = {},
  disabled = false,
}: ContractFormProps) {
  const patch = (partial: Partial<ContractFormState>) =>
    onChange({ ...value, ...partial });
  const isSeller = value.client_role === "seller";

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {selectClient ? (
          <ClientPicker
            label="Klient *"
            value={value.client ? Number(value.client) : null}
            onChange={(id) =>
              patch({ client: id ? String(id) : "", property: "" })
            }
            role={value.client_role}
            error={errors.client}
            disabled={disabled}
          />
        ) : null}

        <FormField label="Rola klienta w umowie *">
          <select
            className={inputClass}
            value={value.client_role}
            disabled={disabled || roles.length < 2}
            onChange={(e) =>
              patch({ client_role: e.target.value as ContractClientRole })
            }
          >
            {roles.map((r) => (
              <option key={r} value={r}>
                {CONTRACT_CLIENT_ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </FormField>

        {isSeller ? (
          <PropertyPicker
            label="Nieruchomość *"
            value={value.property ? Number(value.property) : null}
            onChange={(id) => patch({ property: id ? String(id) : "" })}
            owner={value.client ? Number(value.client) : undefined}
            disabled={disabled || !value.client}
            error={errors.property}
            hint={value.client ? undefined : "Najpierw wybierz klienta."}
            placeholder="Szukaj wśród ofert klienta…"
            emptyText={(q) =>
              q
                ? `Klient nie ma oferty pasującej do „${q}”.`
                : "Klient nie ma jeszcze żadnej oferty. Najpierw ją dodaj."
            }
          />
        ) : (
          <p className="self-end pb-2 text-xs text-foreground/50">
            Umowa kupna jest ogólna i nie dotyczy konkretnej oferty.
          </p>
        )}

        {agents ? (
          <AgentPicker
            agents={agents}
            value={value.agent ? Number(value.agent) : null}
            onChange={(id) => patch({ agent: id ? String(id) : "" })}
            hint="Puste pole oznacza, że umowę zawiera bieżący użytkownik."
            disabled={disabled}
          />
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label="Typ umowy *">
          <select
            className={inputClass}
            value={value.contract_type}
            disabled={disabled}
            onChange={(e) =>
              patch({ contract_type: e.target.value as ContractType })
            }
          >
            {(Object.keys(CONTRACT_TYPE_LABELS) as ContractType[]).map((t) => (
              <option key={t} value={t}>
                {CONTRACT_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Typ prowizji *">
          <select
            className={inputClass}
            value={value.commission_type}
            disabled={disabled}
            onChange={(e) =>
              patch({ commission_type: e.target.value as CommissionType })
            }
          >
            {(Object.keys(COMMISSION_TYPE_LABELS) as CommissionType[]).map(
              (t) => (
                <option key={t} value={t}>
                  {COMMISSION_TYPE_LABELS[t]}
                </option>
              ),
            )}
          </select>
        </FormField>
        <FormField
          label={`Prowizja * ${value.commission_type === "percent" ? "(%)" : "(PLN)"}`}
          error={errors.commission_value}
        >
          <input
            type="number"
            min={0}
            step="0.01"
            className={inputClass}
            value={value.commission_value}
            disabled={disabled}
            onChange={(e) => patch({ commission_value: e.target.value })}
          />
        </FormField>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Data zawarcia *" error={errors.start_date}>
          <input
            type="date"
            className={inputClass}
            value={value.start_date}
            disabled={disabled}
            onChange={(e) => patch({ start_date: e.target.value })}
          />
        </FormField>
        <FormField label="Obowiązuje do" error={errors.end_date}>
          <input
            type="date"
            className={inputClass}
            value={value.end_date}
            disabled={disabled}
            onChange={(e) => patch({ end_date: e.target.value })}
          />
        </FormField>
      </div>

      <FormField
        label="Plik umowy (PDF, skan)"
        error={errors.file}
        hint={
          value.file
            ? undefined
            : currentFileName
              ? `Obecny plik: ${currentFileName}. Wybierz nowy, aby go podmienić.`
              : "PDF, JPG, PNG lub DOCX, do 25 MB."
        }
      >
        <span className="mt-1 flex min-h-10 items-center gap-3 rounded-md border border-dashed border-primary/25 bg-primary/[0.02] px-3 py-2 text-sm">
          <FileText
            size={16}
            strokeWidth={1.75}
            aria-hidden
            className="text-primary/60"
          />
          <span className="min-w-0 flex-1 truncate text-foreground/70">
            {value.file ? value.file.name : "Wybierz plik…"}
          </span>
          <input
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
            disabled={disabled}
            className="sr-only"
            onChange={(e) => patch({ file: e.target.files?.[0] ?? null })}
          />
        </span>
      </FormField>
    </div>
  );
}

/** Zamienia stan formularza na body API (bez pliku — ten idzie osobnym żądaniem). */
export function contractFormToBody(form: ContractFormState) {
  return {
    client: Number(form.client),
    property:
      form.client_role === "seller" && form.property
        ? Number(form.property)
        : null,
    agent: form.agent ? Number(form.agent) : undefined,
    contract_type: form.contract_type,
    client_role: form.client_role,
    commission_type: form.commission_type,
    commission_value: Number(form.commission_value),
    start_date: form.start_date,
    end_date: form.end_date || null,
  };
}
