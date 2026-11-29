import type { Metadata } from "next";
import { renderEditableSitePage } from "@/components/site/editor/EditableSitePage";
import { agencyMeta } from "@/lib/site/seo";
import { getAgency } from "@/lib/site/tenant";

// Wyniki zależą od filtrów w adresie — zawsze renderujemy na żądanie.
export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata(): Promise<Metadata> {
  const tenant = await getAgency();
  if (!tenant) return { title: "Oferty" };
  return agencyMeta({
    agency: tenant.agency,
    host: tenant.host,
    title: "Oferty",
    path: "/oferty",
  });
}

/** Strona ofert — układ modułów (mapa, filtry, wyniki…) z edytora strony. */
export default function PublicListingsPage({ searchParams }: Props) {
  return renderEditableSitePage({ page: "offers", searchParams });
}
