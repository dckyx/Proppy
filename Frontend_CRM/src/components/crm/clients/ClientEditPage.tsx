/** Profil klienta: dane i rola (z umowami pośrednictwa), nieruchomości sprzedającego oraz wymagania i dopasowania kupującego */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CrmPageHeader } from "@/components/crm/shell/CrmPageHeader";
import {
  PropertyTabs,
  usePropertyTab,
  type PropertyTab,
} from "@/components/crm/properties/PropertyTabs";
import { useAuth } from "@/components/crm/auth/AuthProvider";
import {
  ClientForm,
  emptyClientForm,
  parseClientForm,
  type ClientFormErrors,
  type ClientFormState,
} from "@/components/crm/clients/ClientForm";
import { ClientReadOnlyView } from "@/components/crm/clients/ClientReadOnlyView";
import { ClientPropertiesSection } from "@/components/crm/clients/ClientPropertiesSection";
import { ClientViewingsSection } from "@/components/crm/clients/ClientViewingsSection";
import {
  RequirementsEditor,
  emptyRequirementsForm,
  requirementsToPayload,
  type RequirementsFormState,
} from "@/components/crm/clients/RequirementsEditor";
import {
  ContractsPanel,
  type ContractDraftRequest,
} from "@/components/crm/contracts/ContractsPanel";
import {
  Link2,
  Loader2,
  Save,
  Sparkles,
  Trash2,
  User,
} from "@/components/crm/icons";
import {
  EmptyState,
  LoadingState,
  buttonClass,
  useToast,
  useConfirm,
} from "@/components/crm/ui";
import {
  getClient,
  listAgents,
  runClientMatching,
  saveClientRequirements,
  softDeleteClient,
  updateClient,
  type CrmAgentOption,
  type CrmClientDetail,
  type CrmMatch,
} from "@/lib/crm/clients";
import { listContracts, type CrmContract } from "@/lib/crm/contracts";
import { plural } from "@/lib/crm/pipeline-labels";
import { listProperties, type CrmPropertyListItem } from "@/lib/crm/properties";
import type { PropertyType } from "@/types";
import type { ContractClientRole } from "@/types/crm";

type ClientEditPageProps = {
  clientId: number;
};

function formFromClient(client: CrmClientDetail): ClientFormState {
  return emptyClientForm({
    first_name: client.first_name,
    last_name: client.last_name,
    email: client.email || "",
    phone: client.phone || "",
    address_city: client.address_city || "",
    address_postal_code: client.address_postal_code || "",
    address_street: client.address_street || "",
    address_house_number: client.address_house_number || "",
    is_buyer: client.is_buyer,
    is_seller: client.is_seller,
    status: client.status,
    assigned_agent: client.assigned_agent,
    notes: client.notes || "",
  });
}

function requirementsFromClient(
  client: CrmClientDetail,
): RequirementsFormState {
  const req = client.requirements;
  if (!req) return emptyRequirementsForm();
  return emptyRequirementsForm({
    property_type: (req.property_type as PropertyType) || "",
    price_min: req.price_min != null ? String(req.price_min) : "",
    price_max: req.price_max != null ? String(req.price_max) : "",
    area_min: req.area_min != null ? String(req.area_min) : "",
    area_max: req.area_max != null ? String(req.area_max) : "",
    areas: req.areas ?? [],
    locations: req.locations ?? [],
  });
}

/** Umowa obowiązuje, gdy ma status „active” i jej data końca jeszcze nie minęła */
function isContractInForce(c: CrmContract): boolean {
  if (c.status !== "active") return false;
  return !c.end_date || c.end_date >= new Date().toISOString().slice(0, 10);
}

export function ClientEditPage({ clientId }: ClientEditPageProps) {
  const router = useRouter();
  const { isAdmin, user: me } = useAuth();
  const { success, error, info } = useToast();
  const confirm = useConfirm();
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const [matching, setMatching] = useState(false);
  const [agents, setAgents] = useState<CrmAgentOption[]>([]);
  const [form, setForm] = useState<ClientFormState>(emptyClientForm());
  const [reqForm, setReqForm] = useState<RequirementsFormState>(
    emptyRequirementsForm(),
  );
  const [formErrors, setFormErrors] = useState<ClientFormErrors>({});
  const [lastMatches, setLastMatches] = useState<CrmMatch[]>([]);
  const [clientName, setClientName] = useState("");
  const [deletionPending, setDeletionPending] = useState(false);
  const [rawClient, setRawClient] = useState<CrmClientDetail | null>(null);
  const [contracts, setContracts] = useState<CrmContract[]>([]);
  const [properties, setProperties] = useState<CrmPropertyListItem[]>([]);
  const [contractDraft, setContractDraft] =
    useState<ContractDraftRequest | null>(null);

  // zakładki jak przy ofercie: "Oferty" dla sprzedających, a "Wymagania" i "Oględziny" dla kupujących
  const tabs: PropertyTab[] = [
    { id: "dane", label: "Dane" },
    { id: "umowy", label: "Umowy" },
    ...(form.is_seller || properties.length > 0
      ? [{ id: "oferty", label: "Oferty" }]
      : []),
    ...(form.is_buyer
      ? [
          { id: "wymagania", label: "Wymagania" },
          { id: "ogledziny", label: "Oględziny" },
        ]
      : []),
  ];
  const [active, setTab] = usePropertyTab(tabs);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getClient(clientId),
      listAgents(),
      listContracts({ client: clientId }),
      listProperties({ owner: clientId, archived: "include" }),
    ])
      .then(([client, agentsRes, contractsRes, propertiesRes]) => {
        if (cancelled) return;
        setAgents(agentsRes.results);
        setClientName(`${client.first_name} ${client.last_name}`.trim());
        setDeletionPending(Boolean(client.deletion_pending));
        setRawClient(client);
        setForm(formFromClient(client));
        setReqForm(requirementsFromClient(client));
        setContracts(contractsRes.results);
        setProperties(propertiesRes.results);
      })
      .catch(() => {
        if (!cancelled) setNotFound(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [clientId]);

  async function handleSaveClient() {
    const { body, errors } = parseClientForm(form);
    if (!body) {
      setFormErrors(errors);
      return;
    }
    setFormErrors({});
    setSaving(true);
    try {
      await updateClient(clientId, body);
      success("Zapisano", "Dane klienta zostały zaktualizowane.");
      setClientName(`${body.first_name} ${body.last_name}`.trim());
    } catch (e) {
      error(
        "Błąd zapisu",
        e instanceof Error ? e.message : "Nie udało się zapisać.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveRequirements() {
    setSaving(true);
    try {
      await saveClientRequirements(clientId, requirementsToPayload(reqForm));
      success("Wymagania zapisane", "Możesz teraz dopasować oferty.");
    } catch (e) {
      error(
        "Błąd wymagań",
        e instanceof Error ? e.message : "Nie udało się zapisać wymagań.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleRunMatching() {
    setMatching(true);
    info("Dopasowanie…", "Szukam ofert spełniających wymagania.");
    try {
      // najpierw zapisujemy wymagania, bo dopasowanie liczy się na danych z bazy
      await saveClientRequirements(clientId, requirementsToPayload(reqForm));
      const result = await runClientMatching(clientId);
      setLastMatches(result.matches ?? []);
      if (result.detail && result.created === 0 && result.updated === 0) {
        info("Dopasowanie", result.detail);
      } else {
        success(
          "Matching zakończony",
          `Nowe: ${result.created}, zaktualizowane: ${result.updated}.`,
        );
      }
    } catch (e) {
      error(
        "Nie udało się dopasować ofert",
        e instanceof Error ? e.message : "Spróbuj ponownie.",
      );
    } finally {
      setMatching(false);
    }
  }

  async function handleDelete() {
    const ok = await confirm(
      isAdmin
        ? { title: "Usunąć klienta?", confirmLabel: "Usuń", danger: true }
        : {
            title: "Wysłać wniosek o usunięcie klienta?",
            description:
              "Administrator zatwierdzi lub odrzuci wniosek. Klient zostanie usunięty dopiero po zatwierdzeniu.",
            confirmLabel: "Wyślij wniosek",
          },
    );
    if (!ok) return;
    try {
      const res = await softDeleteClient(clientId);
      if (res?.pending_approval) {
        setDeletionPending(true);
        success(
          "Wniosek wysłany",
          "Administrator zatwierdzi lub odrzuci usunięcie klienta.",
        );
        return;
      }
      success("Usunięto", "Klient został oznaczony jako usunięty.");
      router.push("/crm/clients");
    } catch (e) {
      error(
        "Błąd usuwania",
        e instanceof Error ? e.message : "Nie udało się usunąć.",
      );
    }
  }

  function openContractForProperty(propertyId: number) {
    setContractDraft({ role: "seller", propertyId });
    setTab("umowy");
  }

  if (loading) {
    return <LoadingState label="Wczytywanie klienta…" />;
  }
  if (notFound) {
    return (
      <EmptyState
        title="Nie znaleziono klienta"
        description="Klient mógł zostać usunięty albo jest przypisany do innego agenta."
        icon={User}
        action={
          <Link href="/crm/clients" className={buttonClass("secondary")}>
            Wróć do listy klientów
          </Link>
        }
      />
    );
  }

  const isBuyer = form.is_buyer;
  const isSeller = form.is_seller;
  // kolejna umowa może być innego rodzaju niż pierwsza (np. sprzedający zaczyna też kupować)
  const roles: ContractClientRole[] =
    isBuyer && !isSeller ? ["buyer", "seller"] : ["seller", "buyer"];
  // cudzych klientów agent może tylko przeglądać (backend też zwraca 403 przy zapisie)
  const readOnly =
    !isAdmin && form.assigned_agent != null && form.assigned_agent !== me?.id;
  const busy = saving || matching;

  // cudzy klient: osobny widok tylko do odczytu zamiast formularza edycji
  if (readOnly && rawClient) {
    return <ClientReadOnlyView client={rawClient} properties={properties} />;
  }

  function handleContractsChange(next: CrmContract[]) {
    setContracts(next);
    // backend dopisuje klientowi rolę z nowej umowy, więc odświeżamy ją też w formularzu
    setForm((prev) => ({
      ...prev,
      is_buyer: prev.is_buyer || next.some((c) => c.client_role === "buyer"),
      is_seller: prev.is_seller || next.some((c) => c.client_role === "seller"),
      // klient z obowiązującą umową nie jest już leadem (tak samo zmienia to backend)
      status:
        prev.status === "lead" && next.some(isContractInForce)
          ? "active"
          : prev.status,
    }));
  }

  return (
    <section className="space-y-6">
      <CrmPageHeader
        title={clientName || "Klient"}
        description={[
          isSeller
            ? `Sprzedający · ${plural(properties.length, ["oferta", "oferty", "ofert"])}`
            : null,
          isBuyer ? "Kupujący" : null,
          plural(contracts.length, ["umowa", "umowy", "umów"]),
        ]
          .filter(Boolean)
          .join(" · ")}
        icon={User}
        actions={
          <div className="flex flex-wrap gap-2">
            {isBuyer ? (
              <Link
                href={`/crm/matches?client=${clientId}`}
                className={buttonClass("secondary")}
              >
                <Link2 size={16} strokeWidth={1.75} aria-hidden />
                Dopasowania
              </Link>
            ) : null}
            {deletionPending ? (
              <span className="inline-flex items-center rounded-agency bg-amber-500/15 px-3 py-2 text-xs font-medium text-amber-900">
                Usunięcie czeka na zatwierdzenie
              </span>
            ) : (
              <button
                type="button"
                onClick={() => void handleDelete()}
                className={buttonClass("danger")}
              >
                <Trash2 size={16} strokeWidth={1.75} aria-hidden />
                {isAdmin ? "Usuń" : "Wnioskuj o usunięcie"}
              </button>
            )}
          </div>
        }
      />
      <PropertyTabs
        tabs={tabs}
        active={active}
        onChange={setTab}
        ariaLabel="Sekcje klienta"
      />

      <div role="tabpanel" id="panel-dane" hidden={active !== "dane"}>
        <div className="space-y-3">
          <ClientForm
            value={form}
            onChange={setForm}
            agents={agents}
            errors={formErrors}
            disabled={busy}
          />
          <div className="flex justify-end">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveClient()}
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
              {saving ? "Zapisywanie…" : "Zapisz dane"}
            </button>
          </div>
        </div>
      </div>

      <div role="tabpanel" id="panel-umowy" hidden={active !== "umowy"}>
        <ContractsPanel
          clientId={clientId}
          roles={roles}
          properties={properties.map((p) => ({
            id: p.id,
            label: p.title,
          }))}
          contracts={contracts}
          onContractsChange={handleContractsChange}
          draft={contractDraft}
          onDraftChange={setContractDraft}
        />
      </div>

      {isSeller || properties.length > 0 ? (
        <div role="tabpanel" id="panel-oferty" hidden={active !== "oferty"}>
          <ClientPropertiesSection
            clientId={clientId}
            properties={properties}
            contracts={contracts}
            onPropertyChange={(updated) =>
              setProperties((prev) =>
                prev.map((p) => (p.id === updated.id ? updated : p)),
              )
            }
            onAddContract={openContractForProperty}
          />
        </div>
      ) : null}

      {isBuyer ? (
        <>
          <div
            role="tabpanel"
            id="panel-wymagania"
            hidden={active !== "wymagania"}
            className="space-y-6"
          >
          <div className="space-y-3">
            <h2 className="font-heading text-lg font-semibold text-foreground">
              Wymagania (matching)
            </h2>
            <p className="text-sm text-foreground/55">
              Ustaw zakres ceny i metrażu, typ oferty oraz lokalizacje (miasta,
              dzielnice lub obszar na mapie).
            </p>
            <RequirementsEditor
              value={reqForm}
              onChange={setReqForm}
              disabled={busy}
            />
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveRequirements()}
                className={buttonClass("secondary")}
              >
                <Save size={16} strokeWidth={1.75} aria-hidden />
                Zapisz wymagania
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRunMatching()}
                className={buttonClass("primary")}
              >
                {matching ? (
                  <Loader2
                    size={16}
                    strokeWidth={1.75}
                    className="animate-spin"
                    aria-hidden
                  />
                ) : (
                  <Sparkles size={16} strokeWidth={1.75} aria-hidden />
                )}
                {matching ? "Trwa dopasowywanie…" : "Dopasuj oferty"}
              </button>
            </div>
          </div>

          {lastMatches.length > 0 ? (
            <div className="space-y-2">
              <h3 className="text-sm font-medium text-foreground/70">
                Ostatni wynik ({lastMatches.length})
              </h3>
              <ul className="divide-y divide-primary/8 rounded-agency border border-primary/10">
                {lastMatches.slice(0, 8).map((m) => (
                  <li
                    key={m.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
                  >
                    <span className="font-medium text-foreground">
                      {m.property_title}
                    </span>
                    <span className="tabular-nums text-foreground/60">
                      {m.score}% · {m.property_city ?? "-"}
                    </span>
                  </li>
                ))}
              </ul>
              <Link
                href={`/crm/matches?client=${clientId}`}
                className="text-sm text-primary underline-offset-2 hover:underline"
              >
                Zobacz wszystkie w skrzynce →
              </Link>
            </div>
          ) : null}
          </div>

          <div
            role="tabpanel"
            id="panel-ogledziny"
            hidden={active !== "ogledziny"}
          >
            <ClientViewingsSection clientId={clientId} />
          </div>
        </>
      ) : null}
    </section>
  );
}
