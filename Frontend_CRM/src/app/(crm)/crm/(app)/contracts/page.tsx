/**
 * Lista umów pośrednictwa (admin) — filtry, tabela, CTA nowa umowa.
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RequireAdmin } from "@/components/crm/auth/RequireRole";
import { CrmPageHeader } from "@/components/crm/CrmPageHeader";
import {
  Building2,
  ExternalLink,
  FileText,
  Percent,
  Plus,
} from "@/components/crm/icons";
import {
  Avatar,
  Badge,
  buttonClass,
  DataTable,
  EmptyState,
  FilterBar,
  FilterSelect,
  MetaItem,
  SearchField,
  useToast,
  type BadgeTone,
} from "@/components/crm/ui";
import {
  formatCommission,
  formatContractDate,
  CONTRACT_CLIENT_ROLE_LABELS,
  CONTRACT_STATUS_LABELS,
  CONTRACT_STATUS_ORDER,
  CONTRACT_TYPE_LABELS,
  contractStatusTone,
} from "@/lib/crm/contract-labels";
import { listContracts, type CrmContract } from "@/lib/crm/contracts";
import type { ContractStatus } from "@/types/crm";

const STATUS_OPTIONS = CONTRACT_STATUS_ORDER.map((s) => ({
  value: s,
  label: CONTRACT_STATUS_LABELS[s],
}));

/** Ile czasu zostało do końca aktywnej umowy — ostrzeżenie, gdy zostało mało. */
function remainingLabel(
  contract: CrmContract,
): { text: string; tone: BadgeTone } | null {
  if (contract.status !== "active" || !contract.end_date) return null;
  const days = Math.ceil(
    (new Date(contract.end_date).getTime() - Date.now()) / 86_400_000,
  );
  if (days < 0) return { text: "Po terminie", tone: "danger" };
  if (days <= 30) return { text: `Kończy się za ${days} dni`, tone: "warning" };
  return null;
}

function ContractsList() {
  const router = useRouter();
  const { error } = useToast();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<CrmContract[]>([]);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");

  const hasActiveFilters = Boolean(q || status);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listContracts({
        q: q || undefined,
        status: status || undefined,
      });
      setRows(data.results);
    } catch (e) {
      error(
        "Błąd umów",
        e instanceof Error ? e.message : "Nie udało się wczytać umów.",
      );
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [q, status, error]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 180);
    return () => window.clearTimeout(t);
  }, [load]);

  const addButton = (
    <Link href="/crm/contracts/new" className={buttonClass("primary")}>
      <Plus size={16} strokeWidth={1.75} aria-hidden />
      Nowa umowa
    </Link>
  );

  return (
    <section className="space-y-6">
      <CrmPageHeader
        title="Umowy"
        description="Umowy pośrednictwa: prowizja, daty, rola klienta i plik PDF."
        icon={FileText}
        actions={addButton}
      />

      <FilterBar
        resultCount={loading ? undefined : rows.length}
        hasActiveFilters={hasActiveFilters}
        onReset={() => {
          setQ("");
          setStatus("");
        }}
      >
        <SearchField
          value={q}
          onChange={setQ}
          placeholder="Klient, oferta, typ…"
        />
        <FilterSelect
          label="Status"
          value={status}
          onChange={setStatus}
          options={STATUS_OPTIONS}
        />
      </FilterBar>

      <DataTable
        loading={loading}
        rows={rows}
        rowKey={(row) => row.id}
        emptyTitle={hasActiveFilters ? "Brak wyników" : "Brak umów"}
        emptyDescription={
          hasActiveFilters
            ? "Żadna umowa nie pasuje do wybranych filtrów."
            : "Utwórz pierwszą umowę pośrednictwa."
        }
        emptyIcon={FileText}
        emptyAction={hasActiveFilters ? undefined : addButton}
        onRowClick={(row) => router.push(`/crm/contracts/${row.id}`)}
        columns={[
          {
            key: "client",
            header: "Klient",
            cell: (row) => {
              const name = row.client_name || `Klient #${row.client}`;
              return (
                <div className="flex items-center gap-3">
                  <Avatar name={name} />
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">
                      {name}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                      <span className="text-xs text-foreground/55">
                        {CONTRACT_CLIENT_ROLE_LABELS[
                          row.client_role as keyof typeof CONTRACT_CLIENT_ROLE_LABELS
                        ] ?? row.client_role}
                      </span>
                      {row.property_title ? (
                        <MetaItem icon={Building2}>
                          {row.property_title}
                        </MetaItem>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            },
          },
          {
            key: "type",
            header: "Typ umowy",
            cell: (row) => (
              <Badge tone="violet">
                {CONTRACT_TYPE_LABELS[
                  row.contract_type as keyof typeof CONTRACT_TYPE_LABELS
                ] ?? row.contract_type}
              </Badge>
            ),
          },
          {
            key: "commission",
            header: "Prowizja",
            cell: (row) => (
              <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-primary">
                {row.commission_type === "percent" ? (
                  <Percent
                    size={13}
                    strokeWidth={2}
                    aria-hidden
                    className="text-foreground/35"
                  />
                ) : null}
                {formatCommission(row.commission_type, row.commission_value)}
              </span>
            ),
          },
          {
            key: "dates",
            header: "Okres obowiązywania",
            cell: (row) => {
              const remaining = remainingLabel(row);
              return (
                <div className="space-y-1">
                  <p className="text-xs tabular-nums text-foreground/70">
                    {formatContractDate(row.start_date)}
                    {row.end_date
                      ? ` – ${formatContractDate(row.end_date)}`
                      : " – bezterminowo"}
                  </p>
                  {remaining ? (
                    <Badge tone={remaining.tone}>{remaining.text}</Badge>
                  ) : null}
                </div>
              );
            },
          },
          {
            key: "status",
            header: "Status",
            cell: (row) => (
              <Badge dot className={contractStatusTone(row.status)}>
                {CONTRACT_STATUS_LABELS[row.status as ContractStatus] ??
                  row.status}
              </Badge>
            ),
          },
          {
            key: "file",
            header: "Dokument",
            cell: (row) =>
              row.file_url ? (
                <a
                  href={row.file_url}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                >
                  <ExternalLink size={13} strokeWidth={1.75} aria-hidden />
                  Otwórz PDF
                </a>
              ) : (
                <span className="text-xs text-foreground/35">Brak pliku</span>
              ),
          },
        ]}
      />
    </section>
  );
}

export default function CrmContractsPage() {
  return (
    <RequireAdmin
      fallback={
        <EmptyState
          title="Brak dostępu"
          description="Umowy są dostępne tylko dla administratora biura."
          icon={FileText}
        />
      }
    >
      <ContractsList />
    </RequireAdmin>
  );
}
