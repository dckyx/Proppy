/**
 * Nieruchomości sprzedającego w jego profilu: status oferty (z szybką zmianą)
 * i umowa pośrednictwa zawarta na daną nieruchomość.
 */
"use client";

import { useState } from "react";
import Link from "next/link";
import { ContractFileLink } from "@/components/crm/contracts/ContractFileLink";
import { PropertyStatusBadge } from "@/components/crm/properties/PropertyStatusBadge";
import {
  StatusConfirmDialog,
  needsStatusConfirm,
} from "@/components/crm/properties/StatusConfirmDialog";
import { canHostViewings } from "@/components/crm/properties/PropertyListCard";
import { NewViewerButton } from "@/components/crm/viewings/NewViewerButton";
import {
  Building2,
  FilePlus,
  Loader2,
  MapPin,
  Plus,
  TriangleAlert,
} from "@/components/crm/icons";
import { Badge, SectionCard, buttonClass, useToast } from "@/components/crm/ui";
import { Photo } from "@/components/ui/Photo";
import {
  CONTRACT_STATUS_LABELS,
  CONTRACT_TYPE_LABELS,
  contractStatusTone,
} from "@/lib/crm/contract-labels";
import type { CrmContract } from "@/lib/crm/contracts";
import {
  changePropertyStatus,
  type CrmPropertyListItem,
} from "@/lib/crm/properties";
import {
  formatPrice,
  STATUS_ACTIONS,
  STATUS_LABELS,
} from "@/lib/crm/property-labels";
import type { ContractStatus, ContractType } from "@/types/crm";
import type { PropertyStatus } from "@/types";

type ClientPropertiesSectionProps = {
  clientId: number;
  properties: CrmPropertyListItem[];
  contracts: CrmContract[];
  onPropertyChange: (updated: CrmPropertyListItem) => void;
  onAddContract: (propertyId: number) => void;
};

export function ClientPropertiesSection({
  clientId,
  properties,
  contracts,
  onPropertyChange,
  onAddContract,
}: ClientPropertiesSectionProps) {
  return (
    <SectionCard
      title={`Nieruchomości klienta (${properties.length})`}
      subtitle="Oferty, których klient jest właścicielem. Każda ma własną umowę pośrednictwa."
      action={
        <Link
          href={`/crm/properties/new?owner=${clientId}`}
          className={buttonClass("secondary", "sm")}
        >
          <Plus size={14} strokeWidth={1.75} aria-hidden />
          Dodaj nieruchomość
        </Link>
      }
    >
      {properties.length === 0 ? (
        <p className="text-sm text-foreground/50">
          Klient nie ma jeszcze żadnej oferty w systemie.
        </p>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {properties.map((p) => (
            <OwnedPropertyCard
              key={p.id}
              property={p}
              contracts={contracts.filter((c) => c.property === p.id)}
              onChange={onPropertyChange}
              onAddContract={() => onAddContract(p.id)}
            />
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

type OwnedPropertyCardProps = {
  property: CrmPropertyListItem;
  contracts: CrmContract[];
  onChange: (updated: CrmPropertyListItem) => void;
  onAddContract: () => void;
};

function OwnedPropertyCard({
  property: p,
  contracts,
  onChange,
  onAddContract,
}: OwnedPropertyCardProps) {
  const { success, error } = useToast();
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const place = [p.location?.city, p.location?.district]
    .filter(Boolean)
    .join(", ");

  async function handleStatus(next: string) {
    setBusy(true);
    try {
      const updated = await changePropertyStatus(p.id, next);
      onChange({
        ...p,
        status: updated.status,
        allowed_transitions: updated.allowed_transitions,
      });
      success("Status oferty", STATUS_LABELS[next as PropertyStatus] ?? next);
    } catch (e) {
      error(
        "Nie zmieniono statusu",
        e instanceof Error ? e.message : "Spróbuj ponownie.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="animate-row-in flex flex-col overflow-hidden rounded-agency border border-primary/10 bg-background">
      <div className="flex gap-3 p-3">
        <Link
          href={`/crm/properties/${p.id}`}
          className="relative h-20 w-28 shrink-0 overflow-hidden rounded-md bg-primary/[0.06]"
        >
          {p.main_image_url ? (
            <Photo
              src={p.main_image_url}
              srcSet={p.main_image_srcset || undefined}
              sizes="112px"
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-foreground/25">
              <Building2 size={24} strokeWidth={1.25} aria-hidden />
            </span>
          )}
        </Link>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-start justify-between gap-2">
            <Link
              href={`/crm/properties/${p.id}`}
              className="line-clamp-2 text-sm font-medium leading-snug text-foreground hover:text-primary"
            >
              {p.title}
            </Link>
            <PropertyStatusBadge status={p.status} />
          </div>
          <p className="text-sm font-semibold tabular-nums text-primary">
            {formatPrice(p.price, p.currency)}
          </p>
          {place ? (
            <p className="flex items-center gap-1 text-xs text-foreground/50">
              <MapPin size={12} strokeWidth={1.75} aria-hidden />
              {place}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-t border-primary/8 px-3 py-2">
        {busy ? (
          <Loader2
            size={14}
            strokeWidth={1.75}
            className="animate-spin text-primary"
            aria-hidden
          />
        ) : null}
        {p.allowed_transitions.map((next) => (
          <button
            key={next}
            type="button"
            disabled={busy}
            onClick={() =>
              needsStatusConfirm(next) ? setPending(next) : void handleStatus(next)
            }
            className={buttonClass(
              next === "active" ? "primary" : "ghost",
              "sm",
            )}
          >
            {STATUS_ACTIONS[next as PropertyStatus] ?? next}
          </button>
        ))}
        {canHostViewings(p.status) ? (
          <span className="ml-auto">
            <NewViewerButton propertyId={p.id} />
          </span>
        ) : null}
      </div>

      <div className="mt-auto border-t border-primary/8 bg-primary/[0.02] px-3 py-2.5">
        {contracts.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
              <TriangleAlert size={14} strokeWidth={1.75} aria-hidden />
              Brak umowy pośrednictwa
            </span>
            <button
              type="button"
              onClick={onAddContract}
              className={buttonClass("secondary", "sm")}
            >
              <FilePlus size={14} strokeWidth={1.75} aria-hidden />
              Dodaj umowę
            </button>
          </div>
        ) : (
          <ul className="space-y-1.5">
            {contracts.map((c) => (
              <li
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <Link
                  href={`/crm/contracts/${c.id}`}
                  className="font-medium text-foreground hover:text-primary"
                >
                  Umowa:{" "}
                  {CONTRACT_TYPE_LABELS[c.contract_type as ContractType] ??
                    c.contract_type}
                </Link>
                <span className="flex items-center gap-2">
                  <Badge className={contractStatusTone(c.status)}>
                    {CONTRACT_STATUS_LABELS[c.status as ContractStatus] ??
                      c.status}
                  </Badge>
                  <ContractFileLink contract={c} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <StatusConfirmDialog
        next={pending}
        title={p.title}
        busy={busy}
        onCancel={() => setPending(null)}
        onConfirm={() => {
          const next = pending;
          setPending(null);
          if (next) void handleStatus(next);
        }}
      />
    </li>
  );
}
