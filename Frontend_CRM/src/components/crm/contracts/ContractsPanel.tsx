/**
 * Umowy pośrednictwa jednego klienta: lista, szybka zmiana statusu, plik, dodawanie.
 *
 * Komponent jest „sterowany” — listę umów i otwarty formularz trzyma rodzic,
 * bo z tych samych danych korzysta też sekcja nieruchomości klienta
 * („Dodaj umowę” przy konkretnej ofercie otwiera ten formularz).
 */
"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ContractForm,
  contractFormToBody,
  emptyContractForm,
  type ContractFormErrors,
  type ContractFormState,
} from "@/components/crm/contracts/ContractForm";
import { ContractFileLink } from "@/components/crm/contracts/ContractFileLink";
import {
  FilePlus,
  FileText,
  Loader2,
  TriangleAlert,
  Upload,
} from "@/components/crm/icons";
import { Badge, buttonClass, useToast } from "@/components/crm/ui";
import {
  CONTRACT_CLIENT_ROLE_LABELS,
  CONTRACT_STATUS_ACTIONS,
  CONTRACT_STATUS_LABELS,
  CONTRACT_TYPE_LABELS,
  contractStatusTone,
  formatCommission,
  formatContractDate,
} from "@/lib/crm/contract-labels";
import {
  changeContractStatus,
  createContract,
  uploadContractFile,
  type CrmContract,
} from "@/lib/crm/contracts";
import { validateContractForm } from "@/schemas/contract";
import type {
  ContractClientRole,
  ContractStatus,
  ContractType,
} from "@/types/crm";

/** Prośba o otwarcie formularza nowej umowy (rola + ewentualnie oferta). */
export type ContractDraftRequest = {
  role: ContractClientRole;
  propertyId?: number;
};

type Option = { id: number; label: string };

type ContractsPanelProps = {
  clientId: number;
  /** Role klienta — tylko je można wybrać w nowej umowie. */
  roles: ContractClientRole[];
  /** Oferty, których właścicielem jest klient. */
  properties: Option[];
  contracts: CrmContract[];
  onContractsChange: (next: CrmContract[]) => void;
  draft: ContractDraftRequest | null;
  onDraftChange: (next: ContractDraftRequest | null) => void;
};

export function ContractsPanel({
  clientId,
  roles,
  properties,
  contracts,
  onContractsChange,
  draft,
  onDraftChange,
}: ContractsPanelProps) {
  const { success, error } = useToast();
  const [busyId, setBusyId] = useState<number | null>(null);

  function replace(updated: CrmContract) {
    onContractsChange(
      contracts.map((c) => (c.id === updated.id ? updated : c)),
    );
  }

  async function handleStatus(contract: CrmContract, next: string) {
    setBusyId(contract.id);
    try {
      replace(await changeContractStatus(contract.id, next));
      success(
        "Status umowy",
        CONTRACT_STATUS_LABELS[next as ContractStatus] ?? next,
      );
    } catch (e) {
      error(
        "Nie zmieniono statusu",
        e instanceof Error ? e.message : "Spróbuj ponownie.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleUpload(contract: CrmContract, file: File) {
    setBusyId(contract.id);
    try {
      replace(await uploadContractFile(contract.id, file));
      success("Dodano plik", file.name);
    } catch (e) {
      error(
        "Nie wgrano pliku",
        e instanceof Error ? e.message : "Spróbuj ponownie.",
      );
    } finally {
      setBusyId(null);
    }
  }

  const defaultRole = roles[0] ?? "buyer";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <FileText
            size={16}
            strokeWidth={1.75}
            aria-hidden
            className="text-primary"
          />
          Umowy pośrednictwa
          <span className="font-normal text-foreground/45">
            ({contracts.length})
          </span>
        </h3>
        {draft ? null : (
          <button
            type="button"
            onClick={() => onDraftChange({ role: defaultRole })}
            className={buttonClass("secondary", "sm")}
          >
            <FilePlus size={14} strokeWidth={1.75} aria-hidden />
            Dodaj umowę pośrednictwa
          </button>
        )}
      </div>

      {contracts.length === 0 && !draft ? (
        <p className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
          <TriangleAlert
            size={14}
            strokeWidth={1.75}
            aria-hidden
            className="mt-0.5 shrink-0"
          />
          Klient nie ma jeszcze umowy. Każdy klient biura powinien mieć zawartą
          umowę pośrednictwa. Dodaj ją razem z plikiem.
        </p>
      ) : null}

      {contracts.length > 0 ? (
        <ul className="divide-y divide-primary/8 rounded-md border border-primary/10">
          {contracts.map((c) => (
            <ContractRow
              key={c.id}
              contract={c}
              busy={busyId === c.id}
              onStatus={(next) => void handleStatus(c, next)}
              onUpload={(file) => void handleUpload(c, file)}
            />
          ))}
        </ul>
      ) : null}

      {draft ? (
        <NewContractForm
          key={`${draft.role}-${draft.propertyId ?? ""}`}
          clientId={clientId}
          draft={draft}
          roles={roles}
          properties={properties}
          onCancel={() => onDraftChange(null)}
          onCreated={(created) => {
            onContractsChange([created, ...contracts]);
            onDraftChange(null);
          }}
        />
      ) : null}
    </div>
  );
}

type ContractRowProps = {
  contract: CrmContract;
  busy: boolean;
  onStatus: (next: string) => void;
  onUpload: (file: File) => void;
};

function ContractRow({
  contract: c,
  busy,
  onStatus,
  onUpload,
}: ContractRowProps) {
  const role =
    CONTRACT_CLIENT_ROLE_LABELS[c.client_role as ContractClientRole] ??
    c.client_role;
  const type =
    CONTRACT_TYPE_LABELS[c.contract_type as ContractType] ?? c.contract_type;

  return (
    <li className="animate-row-in flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/crm/contracts/${c.id}`}
            className="text-sm font-medium text-foreground hover:text-primary hover:underline"
          >
            {role} · {type}
          </Link>
          <Badge dot className={contractStatusTone(c.status)}>
            {CONTRACT_STATUS_LABELS[c.status as ContractStatus] ?? c.status}
          </Badge>
        </div>
        <p className="text-xs text-foreground/55">
          {c.property ? (
            <>
              <Link
                href={`/crm/properties/${c.property}`}
                className="text-primary hover:underline"
              >
                {c.property_title || `Oferta #${c.property}`}
              </Link>
              {" · "}
            </>
          ) : (
            "Umowa ogólna · "
          )}
          prowizja {formatCommission(c.commission_type, c.commission_value)} ·
          od {formatContractDate(c.start_date)}
          {c.end_date ? ` do ${formatContractDate(c.end_date)}` : ""}
        </p>
        <ContractFileLink contract={c} />
      </div>

      <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
        {busy ? (
          <Loader2
            size={14}
            strokeWidth={1.75}
            className="animate-spin text-primary"
            aria-hidden
          />
        ) : null}
        {(c.allowed_transitions ?? []).map((next) => (
          <button
            key={next}
            type="button"
            disabled={busy}
            onClick={() => onStatus(next)}
            className={buttonClass(
              next === "active" ? "primary" : "ghost",
              "sm",
            )}
          >
            {CONTRACT_STATUS_ACTIONS[next as ContractStatus] ?? next}
          </button>
        ))}
        <label
          className={[buttonClass("ghost", "sm"), "cursor-pointer"].join(" ")}
        >
          <Upload size={13} strokeWidth={1.75} aria-hidden />
          {c.file_url ? "Podmień plik" : "Dodaj plik"}
          <input
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
            disabled={busy}
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUpload(file);
              e.target.value = "";
            }}
          />
        </label>
      </div>
    </li>
  );
}

type NewContractFormProps = {
  clientId: number;
  draft: ContractDraftRequest;
  roles: ContractClientRole[];
  properties: Option[];
  onCancel: () => void;
  onCreated: (contract: CrmContract) => void;
};

function NewContractForm({
  clientId,
  draft,
  roles,
  properties,
  onCancel,
  onCreated,
}: NewContractFormProps) {
  const { success, error } = useToast();
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<ContractFormErrors>({});
  const [form, setForm] = useState<ContractFormState>(() =>
    emptyContractForm({
      client: String(clientId),
      client_role: draft.role,
      property: draft.propertyId ? String(draft.propertyId) : "",
      contract_type: draft.role === "buyer" ? "open" : "exclusive",
    }),
  );

  async function save() {
    const nextErrors = validateContractForm(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setSaving(true);
    try {
      let created = await createContract(contractFormToBody(form));
      if (form.file) created = await uploadContractFile(created.id, form.file);
      success(
        "Dodano umowę",
        form.file
          ? "Umowa zapisana razem z plikiem."
          : "Pamiętaj o dołączeniu pliku.",
      );
      onCreated(created);
    } catch (e) {
      error(
        "Nie zapisano umowy",
        e instanceof Error ? e.message : "Spróbuj ponownie.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="animate-fade-in space-y-4 rounded-md border border-primary/15 bg-primary/[0.02] p-4">
      <p className="text-sm font-medium text-foreground">
        Nowa umowa pośrednictwa
      </p>
      <ContractForm
        value={form}
        onChange={setForm}
        roles={roles}
        errors={errors}
        disabled={saving}
      />
      {form.client_role === "seller" && properties.length === 0 ? (
        <p className="text-xs text-foreground/60">
          Umowa sprzedaży dotyczy konkretnej nieruchomości.{" "}
          <Link
            href={`/crm/properties/new?owner=${clientId}`}
            className="font-medium text-primary hover:underline"
          >
            Dodaj nieruchomość klienta
          </Link>{" "}
          (umowę dodasz potem przy tej ofercie).
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className={buttonClass("ghost")}
        >
          Anuluj
        </button>
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving}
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
            <FilePlus size={16} strokeWidth={1.75} aria-hidden />
          )}
          Zapisz umowę
        </button>
      </div>
    </div>
  );
}
