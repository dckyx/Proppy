/** Szczegóły i edycja umowy: plik, status i pola */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/crm/auth/AuthProvider";
import { CrmPageHeader } from "@/components/crm/shell/CrmPageHeader";
import {
  ContractForm,
  contractFormToBody,
  emptyContractForm,
  type ContractFormErrors,
  type ContractFormState,
} from "@/components/crm/contracts/ContractForm";
import { ContractFileLink, ContractFileMeta } from "@/components/crm/contracts/ContractFileLink";
import { ContractStatusWorkflow } from "@/components/crm/contracts/ContractStatusWorkflow";
import { FileText, Loader2, Save, Trash2, User } from "@/components/crm/icons";
import {
  EmptyState,
  LoadingState,
  SectionCard,
  buttonClass,
  useToast,
  useConfirm,
} from "@/components/crm/ui";
import { listAgents, type CrmAgentOption } from "@/lib/crm/clients";
import {
  CONTRACT_STATUS_LABELS,
  formatCommission,
  formatContractDate,
} from "@/lib/crm/contract-labels";
import {
  changeContractStatus,
  deleteContract,
  getContract,
  updateContract,
  uploadContractFile,
  type CrmContract,
} from "@/lib/crm/contracts";
import { validateContractForm } from "@/schemas/contract";
import type { ContractStatus } from "@/types/crm";

type ContractEditProps = {
  contractId: number;
};

function formFromContract(c: CrmContract): ContractFormState {
  return emptyContractForm({
    client: String(c.client),
    property: c.property ? String(c.property) : "",
    agent: String(c.agent),
    contract_type: c.contract_type as ContractFormState["contract_type"],
    client_role: c.client_role as ContractFormState["client_role"],
    commission_type: c.commission_type as ContractFormState["commission_type"],
    commission_value: String(c.commission_value),
    start_date: c.start_date,
    end_date: c.end_date || "",
  });
}

export function ContractEditPage({ contractId }: ContractEditProps) {
  const router = useRouter();
  const { isAdmin } = useAuth();
  const { success, error } = useToast();
  const confirm = useConfirm();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [contract, setContract] = useState<CrmContract | null>(null);
  const [form, setForm] = useState<ContractFormState>(emptyContractForm());
  const [errors, setErrors] = useState<ContractFormErrors>({});
  const [agents, setAgents] = useState<CrmAgentOption[]>([]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getContract(contractId), listAgents()])
      .then(([c, agentsRes]) => {
        if (cancelled) return;
        setContract(c);
        setAgents(agentsRes.results);
        setForm(formFromContract(c));
      })
      .catch(() => !cancelled && setContract(null))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [contractId]);

  const fileLocked =
    contract?.status === "completed" || contract?.status === "cancelled";

  async function handleSave() {
    const nextErrors = validateContractForm(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setSaving(true);
    try {
      let updated = await updateContract(contractId, contractFormToBody(form));
      if (form.file && !fileLocked) updated = await uploadContractFile(contractId, form.file);
      setContract(updated);
      setForm(formFromContract(updated));
      success("Zapisano", "Dane umowy zaktualizowane.");
    } catch (e) {
      error(
        "Błąd zapisu",
        e instanceof Error ? e.message : "Nie udało się zapisać.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleStatus(next: string) {
    setSaving(true);
    try {
      setContract(await changeContractStatus(contractId, next));
      success("Status", CONTRACT_STATUS_LABELS[next as ContractStatus] ?? next);
    } catch (e) {
      error(
        "Błąd statusu",
        e instanceof Error ? e.message : "Niedozwolone przejście.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!contract) return;
    if (!(await confirm({ title: "Usunąć tę umowę?", confirmLabel: "Usuń", danger: true }))) return;
    try {
      await deleteContract(contractId);
      success("Usunięto", "Umowa usunięta.");
      router.push(
        isAdmin ? "/crm/contracts" : `/crm/clients/${contract.client}`,
      );
    } catch (e) {
      error("Błąd", e instanceof Error ? e.message : "Nie udało się usunąć.");
    }
  }

  if (loading) return <LoadingState label="Wczytywanie umowy…" />;
  if (!contract) {
    return (
      <EmptyState
        title="Nie znaleziono umowy"
        description="Umowa mogła zostać usunięta albo należy do klienta innego agenta."
        icon={FileText}
      />
    );
  }

  return (
    <section className="space-y-6">
      <CrmPageHeader
        title={`Umowa #${contract.id}`}
        description={`${contract.client_name || `Klient #${contract.client}`} · ${formatCommission(contract.commission_type, contract.commission_value)} · od ${formatContractDate(contract.start_date)}`}
        icon={FileText}
        actions={
          <>
            <Link
              href={`/crm/clients/${contract.client}`}
              className={buttonClass("secondary")}
            >
              <User size={16} strokeWidth={1.75} aria-hidden />
              Profil klienta
            </Link>
            <button
              type="button"
              onClick={() => void handleDelete()}
              className={buttonClass("danger")}
            >
              <Trash2 size={16} strokeWidth={1.75} aria-hidden />
              Usuń
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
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
                <Save size={16} strokeWidth={1.75} aria-hidden />
              )}
              Zapisz
            </button>
          </>
        }
      />

      <ContractStatusWorkflow
        status={contract.status}
        allowed={contract.allowed_transitions ?? []}
        busy={saving}
        onChange={(s) => void handleStatus(s)}
      />

      <SectionCard
        title="Dane umowy"
        action={<ContractFileLink contract={contract} />}
      >
        {contract.property ? (
          <p className="mb-4 text-xs text-foreground/55">
            Nieruchomość:{" "}
            <Link
              href={`/crm/properties/${contract.property}`}
              className="font-medium text-primary hover:underline"
            >
              {contract.property_title || `#${contract.property}`}
            </Link>
          </p>
        ) : null}
        <ContractFileMeta contract={contract} />
        <ContractForm
          value={form}
          onChange={setForm}
          agents={agents}
          currentFileName={contract.file_name}
          fileLocked={fileLocked}
          errors={errors}
          disabled={saving}
        />
      </SectionCard>
    </section>
  );
}
