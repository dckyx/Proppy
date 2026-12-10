import type { Metadata } from "next";
import { renderEditableSitePage } from "@/components/site/editor/EditableSitePage";
import { getServerLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n";
import { agencyMeta } from "@/lib/site/seo";
import { getAgency } from "@/lib/site/tenant";

// wyniki zależą od filtrów w adresie, więc zawsze rysujemy je na żądanie
export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata(): Promise<Metadata> {
  const tenant = await getAgency();
  const title = translate(await getServerLocale(), "public.nav.offers");
  if (!tenant) return { title };
  return agencyMeta({
    agency: tenant.agency,
    host: tenant.host,
    title,
    path: "/oferty",
  });
}

/** Strona ofert */
export default function PublicListingsPage({ searchParams }: Props) {
  return renderEditableSitePage({ page: "offers", searchParams });
}
