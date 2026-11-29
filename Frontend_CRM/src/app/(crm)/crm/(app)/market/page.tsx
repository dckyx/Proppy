/**
 * Ceny transakcyjne — mapa i lista transakcji z rejestru RCN dla wskazanej lokalizacji.
 */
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
        description="Rzeczywiste ceny sprzedaży z rejestru RCN wokół wskazanego miejsca. Źródło: Geoportal."
      />
      <TransactionsTool />
    </div>
  );
}
