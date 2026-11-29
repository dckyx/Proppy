/**
 * Lista klientów CRM — filtry, tabela, przejście do edycji.
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/crm/auth/AuthProvider";
import { CrmPageHeader } from "@/components/crm/shell/CrmPageHeader";
import { ClientDeletionRequests } from "@/components/crm/clients/ClientDeletionRequests";
import {
  Home,
  Mail,
  Phone,
  Plus,
  ShoppingBag,
  Sparkles,
  User,
  Users,
} from "@/components/crm/icons";
import {
  Avatar,
  Badge,
  buttonClass,
  DataTable,
  FilterBar,
  FilterChips,
  FilterGroup,
  MetaItem,
  SearchField,
  SegmentedControl,
  useToast,
} from "@/components/crm/ui";
import { AgentPicker } from "@/components/crm/team/AgentPicker";
import {
  listAgents,
  listClientsFull,
  type CrmAgentOption,
  type CrmClientListItem,
} from "@/lib/crm/clients";
import {
  CLIENT_STATUS_LABELS,
  clientStatusTone,
} from "@/lib/crm/client-labels";
import type { ClientStatus } from "@/types";

/** Kolor kropki przy statusie: ten sam, co w znaczniku w tabeli. */
const STATUS_DOT: Record<ClientStatus, string> = {
  lead: "bg-sky-500",
  active: "bg-emerald-500",
  inactive: "bg-foreground/35",
  archived: "bg-amber-500",
};

const STATUS_OPTIONS = (
  Object.keys(CLIENT_STATUS_LABELS) as ClientStatus[]
).map((s) => ({
  value: s,
  label: CLIENT_STATUS_LABELS[s],
  dotClass: STATUS_DOT[s],
}));

const ROLE_OPTIONS = [
  { value: "", label: "Wszyscy", icon: Users },
  { value: "buyer", label: "Kupujący", icon: ShoppingBag },
  { value: "seller", label: "Sprzedający", icon: Home },
];

export default function CrmClientsPage() {
  const router = useRouter();
  const { error } = useToast();
  const { user, isAdmin } = useAuth();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<CrmClientListItem[]>([]);
  const [agents, setAgents] = useState<CrmAgentOption[]>([]);
  const [agentsReady, setAgentsReady] = useState(false);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [role, setRole] = useState("");
  // Agent domyślnie widzi swoich klientów (może zdjąć filtr i przeglądać pozostałych).
  const defaultAgentId = !isAdmin && user ? String(user.id) : "";
  const [agentId, setAgentId] = useState(defaultAgentId);

  const mine = Boolean(user && agentId === String(user.id));
  const hasActiveFilters = Boolean(
    q || status || role || agentId !== defaultAgentId,
  );

  function resetFilters() {
    setQ("");
    setStatus("");
    setRole("");
    setAgentId(defaultAgentId);
  }

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listClientsFull({
        q: q || undefined,
        status: status || undefined,
        role: role || undefined,
        assigned_agent: agentId || undefined,
      });
      setRows(data.results);
    } catch (e) {
      error(
        "Nie wczytano klientów",
        e instanceof Error ? e.message : "Sprawdź API / logowanie.",
      );
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [q, status, role, agentId, error]);

  useEffect(() => {
    void listAgents()
      .then((r) => setAgents(r.results))
      .catch(() => setAgents([]))
      .finally(() => setAgentsReady(true));
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 200);
    return () => window.clearTimeout(t);
  }, [load]);

  const addButton = (
    <Link href="/crm/clients/new" className={buttonClass("primary")}>
      <Plus size={16} strokeWidth={1.75} aria-hidden />
      Dodaj klienta
    </Link>
  );

  return (
    <section className="space-y-6">
      <CrmPageHeader
        title="Klienci"
        description="Kupujący, sprzedający i ich wymagania. Domyślnie widzisz swoich, resztę możesz przeglądać."
        icon={Users}
        actions={addButton}
      />

      {isAdmin ? <ClientDeletionRequests onApproved={() => void load()} /> : null}

      <FilterBar
        resultCount={loading ? undefined : rows.length}
        hasActiveFilters={hasActiveFilters}
        onReset={resetFilters}
      >
        <SearchField
          value={q}
          onChange={setQ}
          placeholder="Imię, nazwisko, e-mail, telefon…"
        />
        {/* Osobny wiersz: wyszukiwarka u góry, filtry pod nią, rozdzielone liniami. */}
        <div className="flex basis-full flex-wrap items-start gap-x-8 gap-y-4 border-t border-primary/8 pt-4">
          <FilterGroup label="Rola">
            <SegmentedControl
              ariaLabel="Rola klienta"
              value={role}
              onChange={setRole}
              options={ROLE_OPTIONS}
            />
          </FilterGroup>
          <FilterChips
            className="lg:border-l lg:border-primary/10 lg:pl-8"
            label="Status"
            value={status}
            onChange={setStatus}
            options={STATUS_OPTIONS}
          />
          <FilterGroup
            label="Opiekun"
            className="w-full lg:w-auto lg:border-l lg:border-primary/10 lg:pl-8"
          >
            <div className="flex flex-wrap items-start gap-2">
              <AgentPicker
                className="w-full sm:w-72"
                label=""
                agents={agents}
                value={agentId ? Number(agentId) : null}
                onChange={(id) => setAgentId(id ? String(id) : "")}
                placeholder={
                  agentsReady ? "Szukaj opiekuna…" : "Ładowanie opiekunów…"
                }
                disabled={!agentsReady}
                limit={50}
              />
              {user ? (
                <button
                  type="button"
                  aria-pressed={mine}
                  onClick={() => setAgentId(mine ? "" : String(user.id))}
                  className={[
                    "inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
                    mine
                      ? "border-transparent bg-primary text-background"
                      : "border-primary/15 text-foreground/70 hover:border-primary/30 hover:bg-primary/5 hover:text-primary",
                  ].join(" ")}
                >
                  <User size={13} strokeWidth={1.75} aria-hidden />
                  Moi klienci
                </button>
              ) : null}
            </div>
          </FilterGroup>
        </div>
      </FilterBar>

      <DataTable
        loading={loading}
        rows={rows}
        rowKey={(row) => row.id}
        emptyTitle={hasActiveFilters ? "Brak wyników" : "Brak klientów"}
        emptyDescription={
          hasActiveFilters
            ? "Żaden klient nie pasuje do wybranych filtrów."
            : "Dodaj pierwszego klienta albo poczekaj na leady ze strony."
        }
        emptyIcon={Users}
        emptyAction={hasActiveFilters ? undefined : addButton}
        onRowClick={(row) => router.push(`/crm/clients/${row.id}`)}
        columns={[
          {
            key: "name",
            header: "Klient",
            cell: (row) => {
              const fullName = `${row.first_name} ${row.last_name}`.trim();
              return (
                <div className="flex items-center gap-3">
                  <Avatar name={fullName} />
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">
                      {fullName}
                    </p>
                    <div className="mt-0.5 flex flex-col gap-0.5">
                      {row.email ? (
                        <MetaItem icon={Mail}>{row.email}</MetaItem>
                      ) : null}
                      {row.phone ? (
                        <MetaItem icon={Phone}>{row.phone}</MetaItem>
                      ) : null}
                      {!row.email && !row.phone ? (
                        <span className="text-xs text-foreground/40">
                          Brak danych kontaktowych
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            },
          },
          {
            key: "roles",
            header: "Rola",
            cell: (row) => (
              <div className="flex flex-wrap gap-1.5">
                {row.is_buyer ? <Badge tone="info">Kupujący</Badge> : null}
                {row.is_seller ? (
                  <Badge tone="violet">Sprzedający</Badge>
                ) : null}
              </div>
            ),
          },
          {
            key: "status",
            header: "Status",
            cell: (row) => (
              <Badge dot className={clientStatusTone(row.status)}>
                {CLIENT_STATUS_LABELS[row.status] ?? row.status}
              </Badge>
            ),
          },
          {
            key: "agent",
            header: "Opiekun",
            cell: (row) =>
              row.assigned_agent_name ? (
                <span className="inline-flex items-center gap-2 text-foreground/75">
                  <Avatar name={row.assigned_agent_name} size="sm" />
                  <span className="truncate">{row.assigned_agent_name}</span>
                </span>
              ) : (
                <span className="text-foreground/40">Nieprzypisany</span>
              ),
          },
          {
            key: "matches",
            header: "Dopasowania",
            className: "text-right",
            cell: (row) => (
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                {row.is_buyer && !row.has_requirements ? (
                  <Badge tone="warning">Brak wymagań</Badge>
                ) : null}
                {row.matches_count > 0 ? (
                  <Badge tone="accent">
                    <Sparkles size={12} strokeWidth={1.75} aria-hidden />
                    {row.matches_count}
                  </Badge>
                ) : (
                  <span className="text-foreground/35">-</span>
                )}
              </div>
            ),
          },
        ]}
      />
    </section>
  );
}
