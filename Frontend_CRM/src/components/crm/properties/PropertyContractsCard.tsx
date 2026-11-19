/**
 * Umowa pośrednictwa sprzedaży przy ofercie — zawarta z właścicielem tej nieruchomości.
 */
"use client";

import { useEffect, useState } from "react";
import {
  ContractsPanel,
  type ContractDraftRequest,
} from "@/components/crm/contracts/ContractsPanel";
import { SectionCard } from "@/components/crm/ui";
import { listContracts, type CrmContract } from "@/lib/crm/contracts";

type PropertyContractsCardProps = {
  propertyId: number;
  propertyTitle: string;
  ownerId: number;
};

export function PropertyContractsCard({
  propertyId,
  propertyTitle,
  ownerId,
}: PropertyContractsCardProps) {
  const [contracts, setContracts] = useState<CrmContract[] | null>(null);
  const [draft, setDraft] = useState<ContractDraftRequest | null>(null);

  useEffect(() => {
    let cancelled = false;
    listContracts({ property: propertyId })
      .then((r) => !cancelled && setContracts(r.results))
      .catch(() => !cancelled && setContracts([]));
    return () => {
      cancelled = true;
    };
  }, [propertyId]);

  return (
    <SectionCard
      title="Umowa pośrednictwa"
      subtitle="Zawarta z właścicielem na tę nieruchomość."
    >
      {contracts === null ? (
        <p className="text-sm text-foreground/45">Ładowanie…</p>
      ) : (
        <ContractsPanel
          clientId={ownerId}
          roles={["seller"]}
          properties={[{ id: propertyId, label: propertyTitle }]}
          contracts={contracts}
          onContractsChange={setContracts}
          draft={draft}
          onDraftChange={(next) => setDraft(next && { ...next, propertyId })}
        />
      )}
    </SectionCard>
  );
}
