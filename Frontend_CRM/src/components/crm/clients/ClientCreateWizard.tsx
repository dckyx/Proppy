/**
 * Kreator nowego klienta.
 *
 *   1. Dane klienta i jedna rola — sprzedaż albo kupno (kupujący może od razu
 *      dostać umowę pośrednictwa kupna). Umowę drugiego rodzaju dodaje się w profilu.
 *   2. Nieruchomość — tylko dla sprzedającego: oferta tworzona od razu z tym klientem
 *      jako właścicielem (można dodać kilka albo pominąć).
 *   3. Umowy i podsumowanie — umowa sprzedaży przy każdej nieruchomości, potem profil.
 *
 * Klient jest zapisywany po kroku 1, bo oferta i umowa muszą wskazywać istniejący rekord.
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/crm/auth/AuthProvider";
import {
  ClientForm,
  emptyClientForm,
  parseClientForm,
  type ClientFormErrors,
  type ClientFormState,
} from "@/components/crm/clients/ClientForm";
import { PossibleDuplicates } from "@/components/crm/clients/PossibleDuplicates";
import {
  ContractForm,
  contractFormToBody,
  emptyContractForm,
  type ContractFormErrors,
  type ContractFormState,
} from "@/components/crm/contracts/ContractForm";
import {
  ContractsPanel,
  type ContractDraftRequest,
} from "@/components/crm/contracts/ContractsPanel";
import {
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  FilePlus,
  Loader2,
  Plus,
  TriangleAlert,
  X,
} from "@/components/crm/icons";
import { PropertyCreateWizard } from "@/components/crm/properties/PropertyCreateWizard";
import { Badge, SectionCard, buttonClass, useToast } from "@/components/crm/ui";
import {
  createClient,
  listAgents,
  updateClient,
  type CrmAgentOption,
  type CrmClientDetail,
} from "@/lib/crm/clients";
import {
  createContract,
  uploadContractFile,
  type CrmContract,
} from "@/lib/crm/contracts";
import type { CrmPropertyDetail } from "@/lib/crm/properties";
import {
  formatPrice,
  STATUS_LABELS,
  statusTone,
} from "@/lib/crm/property-labels";
import { validateContractForm } from "@/schemas/contract";
import type { PropertyStatus } from "@/types";
import type { ContractClientRole } from "@/types/crm";

type StepId = "client" | "property" | "summary";

const STEP_LABELS: Record<StepId, string> = {
  client: "Dane klienta",
  property: "Nieruchomość",
  summary: "Umowy i podsumowanie",
};

export function ClientCreateWizard() {
  const router = useRouter();
  const { user } = useAuth();
  const { success, error } = useToast();

  const [step, setStep] = useState<StepId>("client");
  const [saving, setSaving] = useState(false);
  const [agents, setAgents] = useState<CrmAgentOption[]>([]);
  const [form, setForm] = useState<ClientFormState>(() =>
    emptyClientForm({ assigned_agent: user?.id ?? null }),
  );
  const [formErrors, setFormErrors] = useState<ClientFormErrors>({});
  const [client, setClient] = useState<CrmClientDetail | null>(null);

  const [buyerContract, setBuyerContract] = useState<ContractFormState | null>(
    null,
  );
  const [buyerContractErrors, setBuyerContractErrors] =
    useState<ContractFormErrors>({});

  const [properties, setProperties] = useState<CrmPropertyDetail[]>([]);
  const [contracts, setContracts] = useState<CrmContract[]>([]);
  const [contractDraft, setContractDraft] =
    useState<ContractDraftRequest | null>(null);

  useEffect(() => {
    void listAgents()
      .then((r) => setAgents(r.results))
      .catch(() => setAgents([]));
  }, []);

  const steps: StepId[] = form.is_seller
    ? ["client", "property", "summary"]
    : ["client", "summary"];
  const roles: ContractClientRole[] = [
    ...(form.is_seller ? (["seller"] as const) : []),
    ...(form.is_buyer ? (["buyer"] as const) : []),
  ];

  async function saveClientStep() {
    const { body, errors } = parseClientForm(form);
    if (!body) {
      setFormErrors(errors);
      return;
    }
    setFormErrors({});

    const draft = form.is_buyer ? buyerContract : null;
    if (draft) {
      // Klient jeszcze nie istnieje — na czas walidacji wstawiamy dowolny numer.
      const draftErrors = validateContractForm({ ...draft, client: "1" });
      setBuyerContractErrors(draftErrors);
      if (Object.keys(draftErrors).length > 0) return;
    }

    setSaving(true);
    try {
      const saved = client
        ? await updateClient(client.id, body)
        : await createClient(body);
      setClient(saved);

      if (draft) {
        let contract = await createContract(
          contractFormToBody({ ...draft, client: String(saved.id) }),
        );
        if (draft.file)
          contract = await uploadContractFile(contract.id, draft.file);
        setContracts((prev) => [contract, ...prev]);
        setBuyerContract(null);
      }

      setStep(body.is_seller ? "property" : "summary");
    } catch (e) {
      error(
        "Nie zapisano klienta",
        e instanceof Error ? e.message : "Spróbuj ponownie.",
      );
    } finally {
      setSaving(false);
    }
  }

  function finish() {
    if (!client) return;
    success("Klient gotowy", `${client.first_name} ${client.last_name}`);
    router.push(`/crm/clients/${client.id}`);
  }

  const stepIndex = steps.indexOf(step);

  return (
    <div className="max-w-4xl space-y-6">
      <ol className="flex flex-wrap gap-2" aria-label="Kroki kreatora">
        {steps.map((id, i) => (
          <li
            key={id}
            aria-current={id === step ? "step" : undefined}
            className={[
              "rounded-md px-2.5 py-1 text-xs font-medium transition",
              id === step
                ? "bg-primary text-background"
                : i < stepIndex
                  ? "bg-primary/10 text-primary"
                  : "bg-foreground/5 text-foreground/40",
            ].join(" ")}
          >
            {i + 1}. {STEP_LABELS[id]}
          </li>
        ))}
      </ol>

      {step === "client" ? (
        <div className="space-y-4">
          {client ? null : (
            <PossibleDuplicates
              firstName={form.first_name}
              lastName={form.last_name}
            />
          )}
          <ClientForm
            value={form}
            onChange={setForm}
            agents={agents}
            errors={formErrors}
            disabled={saving}
            singleRole
            roleFooter={
              <RoleContractHint
                isBuyer={form.is_buyer}
                isSeller={form.is_seller}
                buyerContract={buyerContract}
                errors={buyerContractErrors}
                disabled={saving}
                onBuyerContractChange={setBuyerContract}
              />
            }
          />
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-primary/10 pt-4">
            <Link href="/crm/clients" className={buttonClass("ghost")}>
              <X size={16} strokeWidth={1.75} aria-hidden />
              Anuluj
            </Link>
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveClientStep()}
              className={buttonClass("primary")}
            >
              {saving ? (
                <Loader2
                  size={16}
                  strokeWidth={1.75}
                  className="animate-spin"
                  aria-hidden
                />
              ) : null}
              {form.is_seller ? "Dalej: nieruchomość" : "Dalej"}
              <ChevronRight size={16} strokeWidth={1.75} aria-hidden />
            </button>
          </div>
        </div>
      ) : null}

      {step === "property" && client ? (
        <div className="space-y-4">
          <SectionCard
            title={`Oferta nieruchomości, właściciel: ${client.first_name} ${client.last_name}`}
            subtitle="Po zapisaniu oferta pojawi się w podsumowaniu, gdzie dodasz do niej umowę pośrednictwa."
          >
            <PropertyCreateWizard
              key={properties.length}
              ownerId={client.id}
              onCreated={(created) => {
                setProperties((prev) => [...prev, created]);
                setStep("summary");
              }}
            />
          </SectionCard>
          <div className="flex flex-wrap justify-between gap-2">
            <button
              type="button"
              onClick={() => setStep("client")}
              className={buttonClass("ghost")}
            >
              <ChevronLeft size={16} strokeWidth={1.75} aria-hidden />
              Dane klienta
            </button>
            <button
              type="button"
              onClick={() => setStep("summary")}
              className={buttonClass("secondary")}
            >
              {properties.length > 0
                ? "Wróć do podsumowania"
                : "Pomiń, dodam ofertę później"}
            </button>
          </div>
        </div>
      ) : null}

      {step === "summary" && client ? (
        <div className="space-y-5">
          <SectionCard
            title={`${client.first_name} ${client.last_name}`}
            subtitle={
              [client.email, client.phone].filter(Boolean).join(" · ") ||
              "Brak danych kontaktowych"
            }
            action={
              <button
                type="button"
                onClick={() => setStep("client")}
                className={buttonClass("ghost", "sm")}
              >
                Edytuj dane
              </button>
            }
          >
            <div className="flex flex-wrap gap-2">
              {client.is_seller ? (
                <Badge tone="violet">Sprzedający</Badge>
              ) : null}
              {client.is_buyer ? <Badge tone="info">Kupujący</Badge> : null}
            </div>
          </SectionCard>

          {client.is_seller ? (
            <SectionCard
              title={`Nieruchomości klienta (${properties.length})`}
              action={
                <button
                  type="button"
                  onClick={() => setStep("property")}
                  className={buttonClass("secondary", "sm")}
                >
                  <Plus size={14} strokeWidth={1.75} aria-hidden />
                  Dodaj nieruchomość
                </button>
              }
            >
              {properties.length === 0 ? (
                <p className="text-sm text-foreground/50">
                  Nie dodano jeszcze oferty.
                </p>
              ) : (
                <ul className="divide-y divide-primary/8 rounded-md border border-primary/10">
                  {properties.map((p) => {
                    const hasContract = contracts.some(
                      (c) => c.property === p.id,
                    );
                    return (
                      <li
                        key={p.id}
                        className="animate-row-in flex flex-wrap items-center gap-3 px-3 py-3"
                      >
                        <Building2
                          size={18}
                          strokeWidth={1.5}
                          aria-hidden
                          className="text-primary/60"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-foreground">
                            {p.title}
                          </p>
                          <p className="text-xs tabular-nums text-foreground/55">
                            {formatPrice(p.price, p.currency)}
                            {p.location?.city ? ` · ${p.location.city}` : ""}
                          </p>
                        </div>
                        <Badge dot className={statusTone(p.status)}>
                          {STATUS_LABELS[p.status as PropertyStatus] ??
                            p.status}
                        </Badge>
                        {hasContract ? (
                          <Badge tone="success">Umowa dodana</Badge>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setContractDraft({
                                role: "seller",
                                propertyId: p.id,
                              })
                            }
                            className={buttonClass("secondary", "sm")}
                          >
                            <FilePlus
                              size={14}
                              strokeWidth={1.75}
                              aria-hidden
                            />
                            Dodaj umowę
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </SectionCard>
          ) : null}

          <SectionCard title="Umowy pośrednictwa">
            <ContractsPanel
              clientId={client.id}
              roles={roles}
              properties={properties.map((p) => ({ id: p.id, label: p.title }))}
              contracts={contracts}
              onContractsChange={setContracts}
              draft={contractDraft}
              onDraftChange={setContractDraft}
            />
          </SectionCard>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-primary/10 pt-4">
            <button
              type="button"
              onClick={() => setStep(client.is_seller ? "property" : "client")}
              className={buttonClass("ghost")}
            >
              <ChevronLeft size={16} strokeWidth={1.75} aria-hidden />
              Wstecz
            </button>
            <button
              type="button"
              onClick={finish}
              className={buttonClass("primary")}
            >
              <Check size={16} strokeWidth={1.75} aria-hidden />
              Zakończ i przejdź do profilu
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

type RoleContractHintProps = {
  isBuyer: boolean;
  isSeller: boolean;
  buyerContract: ContractFormState | null;
  errors: ContractFormErrors;
  disabled: boolean;
  onBuyerContractChange: (next: ContractFormState | null) => void;
};

/** Pod wyborem roli: umowa kupna od razu w formularzu, umowa sprzedaży — w kroku z ofertą. */
function RoleContractHint({
  isBuyer,
  isSeller,
  buyerContract,
  errors,
  disabled,
  onBuyerContractChange,
}: RoleContractHintProps) {
  if (!isBuyer && !isSeller) return null;

  return (
    <div className="space-y-3">
      {isSeller ? (
        <p className="flex items-start gap-2 text-xs text-foreground/60">
          <FilePlus
            size={14}
            strokeWidth={1.75}
            aria-hidden
            className="mt-0.5 shrink-0 text-primary"
          />
          Umowę pośrednictwa sprzedaży dodasz w kolejnych krokach. Zawiera się
          ją na konkretną nieruchomość.
        </p>
      ) : null}

      {isBuyer && !buyerContract ? (
        <button
          type="button"
          disabled={disabled}
          onClick={() =>
            onBuyerContractChange(
              emptyContractForm({
                client_role: "buyer",
                contract_type: "open",
              }),
            )
          }
          className={buttonClass("secondary", "sm")}
        >
          <FilePlus size={14} strokeWidth={1.75} aria-hidden />
          Dodaj umowę pośrednictwa (kupno)
        </button>
      ) : null}

      {isBuyer && buyerContract ? (
        <div className="animate-fade-in space-y-3 rounded-md border border-primary/15 bg-primary/[0.02] p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-foreground">
              Umowa pośrednictwa kupna
            </p>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onBuyerContractChange(null)}
              className={buttonClass("ghost", "sm")}
            >
              Usuń
            </button>
          </div>
          <ContractForm
            value={buyerContract}
            onChange={onBuyerContractChange}
            roles={["buyer"]}
            errors={errors}
            disabled={disabled}
          />
        </div>
      ) : null}

      {isBuyer && !buyerContract ? (
        <p className="flex items-start gap-2 text-xs text-amber-800">
          <TriangleAlert
            size={14}
            strokeWidth={1.75}
            aria-hidden
            className="mt-0.5 shrink-0"
          />
          Klient powinien mieć zawartą umowę. Możesz ją dodać teraz albo w
          podsumowaniu.
        </p>
      ) : null}
    </div>
  );
}
