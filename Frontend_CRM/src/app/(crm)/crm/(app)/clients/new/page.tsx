/** Strona nowego klienta CRM (kreator) */
"use client";

import { CrmPageHeader } from "@/components/crm/shell/CrmPageHeader";
import { ClientCreateWizard } from "@/components/crm/clients/ClientCreateWizard";
import { UserPlus } from "@/components/crm/icons";

export default function CrmClientNewPage() {
  return (
    <section className="space-y-6">
      <CrmPageHeader
        title="Nowy klient"
        description="Dane klienta i umowa"
        icon={UserPlus}
      />
      <ClientCreateWizard />
    </section>
  );
}
