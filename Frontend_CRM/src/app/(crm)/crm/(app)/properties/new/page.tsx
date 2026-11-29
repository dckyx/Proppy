/**
 * Kreator nowej oferty — nagłówek + wizard (client, bo ikona Lucide).
 * `?owner=ID` — oferta od razu przypisana do klienta (przycisk w profilu sprzedającego).
 */
"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { CrmPageHeader } from "@/components/crm/shell/CrmPageHeader";
import { CirclePlus } from "@/components/crm/icons";
import { PropertyCreateWizard } from "@/components/crm/properties/PropertyCreateWizard";

function WizardWithOwner() {
  const owner = Number(useSearchParams().get("owner"));
  return <PropertyCreateWizard ownerId={owner > 0 ? owner : null} />;
}

export default function NewPropertyPage() {
  return (
    <section className="space-y-6">
      <CrmPageHeader
        title="Nowa oferta"
        description="Wybierz typ nieruchomości, uzupełnij dane i wskaż lokalizację na mapie."
        icon={CirclePlus}
      />
      <Suspense fallback={null}>
        <WizardWithOwner />
      </Suspense>
    </section>
  );
}
