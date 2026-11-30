/** Ceny transakcyjne: mapa i lista transakcji z RCN */
"use client";

import { CrmPageHeader } from "@/components/crm/shell/CrmPageHeader";
import { Landmark } from "@/components/crm/icons";
import { TransactionsTool } from "@/components/crm/market/TransactionsTool";

export default function MarketPage() {
  return (
    <div className="space-y-6">
      <CrmPageHeader
        icon={Landmark}
        title="Ceny transakcyjne"
        description="Ceny z rejestru RCN"
      />
      <TransactionsTool />
    </div>
  );
}
