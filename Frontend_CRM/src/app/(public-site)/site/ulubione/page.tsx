import type { Metadata } from "next";
import { SavedOffers } from "@/components/site/offers/SavedOffers";
import { getServerLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n";
import { agencyMeta } from "@/lib/site/seo";
import { getAgency } from "@/lib/site/tenant";

export async function generateMetadata(): Promise<Metadata> {
  const tenant = await getAgency();
  const title = translate(await getServerLocale(), "public.favorites");
  if (!tenant) return { title };
  return {
    ...agencyMeta({ agency: tenant.agency, host: tenant.host, title, path: "/ulubione" }),
    // lista jest osobista i zapisana w przeglądarce, więc nie ma czego indeksować
    robots: { index: false, follow: false },
  };
}

export default function FavoritesPage() {
  return <SavedOffers />;
}
