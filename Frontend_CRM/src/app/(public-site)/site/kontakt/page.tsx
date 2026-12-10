import type { Metadata } from "next";
import { renderEditableSitePage } from "@/components/site/editor/EditableSitePage";
import { getServerLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n";
import { agencyMeta } from "@/lib/site/seo";
import { getAgency } from "@/lib/site/tenant";

export async function generateMetadata(): Promise<Metadata> {
  const tenant = await getAgency();
  const title = translate(await getServerLocale(), "public.nav.contact");
  if (!tenant) return { title };
  return agencyMeta({
    agency: tenant.agency,
    host: tenant.host,
    title,
    path: "/kontakt",
  });
}

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  return renderEditableSitePage({ page: "contact", searchParams });
}
