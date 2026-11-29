import type { Metadata } from "next";
import { renderEditableSitePage } from "@/components/site/editor/EditableSitePage";
import { agencyMeta } from "@/lib/site/seo";
import { getAgency } from "@/lib/site/tenant";

export async function generateMetadata(): Promise<Metadata> {
  const tenant = await getAgency();
  if (!tenant) return { title: "Kontakt" };
  return agencyMeta({
    agency: tenant.agency,
    host: tenant.host,
    title: "Kontakt",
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
