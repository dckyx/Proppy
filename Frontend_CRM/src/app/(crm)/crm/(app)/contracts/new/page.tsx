/**
 * Tworzenie nowej umowy pośrednictwa (admin).
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RequireAdmin } from "@/components/crm/auth/RequireRole";
import { CrmPageHeader } from "@/components/crm/shell/CrmPageHeader";
import {
  ContractForm,
  contractFormToBody,
  emptyContractForm,
  type ContractFormErrors,
  type ContractFormState,
} from "@/components/crm/contracts/ContractForm";
import { FileText, Loader2, Plus, X } from "@/components/crm/icons";
import {
  EmptyState,
  SectionCard,
  buttonClass,
  useToast,
} from "@/components/crm/ui";
import { listAgents, type CrmAgentOption } from "@/lib/crm/clients";
import { createContract, uploadContractFile } from "@/lib/crm/contracts";
import { validateContractForm } from "@/schemas/contract";

function NewContractInner() {
  const router = useRouter();
  const { success, error } = useToast();
  const [form, setForm] = useState<ContractFormState>(emptyContractForm());
  const [errors, setErrors] = useState<ContractFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [agents, setAgents] = useState<CrmAgentOption[]>([]);

  useEffect(() => {
    void listAgents()
      .then((r) => setAgents(r.results))
      .catch(() => setAgents([]));
  }, []);

  async function handleSubmit() {
    const nextErrors = validateContractForm(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setSaving(true);
    try {
      const created = await createContract(contractFormToBody(form));
      if (form.file) await uploadContractFile(created.id, form.file);
      success("Utworzono", "Umowa zapisana jako szkic.");
      router.push(`/crm/contracts/${created.id}`);
    } catch (e) {
      error(
        "Błąd tworzenia",
        e instanceof Error ? e.message : "Nie udało się utworzyć umowy.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-6">
      <CrmPageHeader
        title="Nowa umowa"
        description="Klient, nieruchomość (przy sprzedaży), prowizja i plik umowy."
        icon={FileText}
        actions={
          <Link href="/crm/contracts" className={buttonClass("secondary")}>
            <X size={16} strokeWidth={1.75} aria-hidden />
            Anuluj
          </Link>
        }
      />

      <SectionCard title="Dane umowy">
        <ContractForm
          value={form}
          onChange={setForm}
          selectClient
          agents={agents}
          errors={errors}
          disabled={saving}
        />
      </SectionCard>

      <div className="flex justify-end gap-2 border-t border-primary/10 pt-4">
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSubmit()}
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
          {saving ? "Zapisywanie…" : "Utwórz umowę"}
        </button>
      </div>
    </section>
  );
}

export default function CrmContractNewPage() {
  return (
    <RequireAdmin
      fallback={
        <EmptyState
          title="Brak dostępu"
          description="Pełna lista umów jest dostępna dla administratora. Umowy swoich klientów dodasz z profilu klienta."
          icon={FileText}
        />
      }
    >
      <NewContractInner />
    </RequireAdmin>
  );
}
