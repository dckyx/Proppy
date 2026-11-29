import type { Metadata } from "next";
import { renderEditableSitePage } from "@/components/site/editor/EditableSitePage";
import { translate } from "@/lib/i18n";
import { getServerLocale } from "@/lib/i18n/server";
import { agencyMeta } from "@/lib/site/seo";
import { getAgency } from "@/lib/site/tenant";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const [tenant, locale] = await Promise.all([getAgency(), getServerLocale()]);
  const title = translate(locale, "public.nav.team");
  if (!tenant) return { title };
  return agencyMeta({
    agency: tenant.agency,
    host: tenant.host,
    title,
    path: "/zespol",
  });
}

/** Strona „Nasz zespół” — układ modułów z edytora strony. */
export default function TeamPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  return renderEditableSitePage({ page: "team", searchParams });
}
