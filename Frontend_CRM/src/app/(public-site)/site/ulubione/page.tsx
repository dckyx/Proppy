import type { Metadata } from "next";
import { SavedOffers } from "@/components/site/offers/SavedOffers";
import { agencyMeta } from "@/lib/site/seo";
import { getAgency } from "@/lib/site/tenant";

export async function generateMetadata(): Promise<Metadata> {
  const tenant = await getAgency();
  if (!tenant) return { title: "Ulubione" };
  return {
    ...agencyMeta({ agency: tenant.agency, host: tenant.host, title: "Ulubione", path: "/ulubione" }),
    // lista jest osobista i zapisana w przeglądarce, więc nie ma czego indeksować
    robots: { index: false, follow: false },
  };
}

export default function FavoritesPage() {
  return <SavedOffers />;
}
