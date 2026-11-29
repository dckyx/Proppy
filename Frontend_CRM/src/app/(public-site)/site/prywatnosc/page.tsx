import type { Metadata } from "next";
import { renderEditableSitePage } from "@/components/site/editor/EditableSitePage";
import { agencyMeta } from "@/lib/site/seo";
import { getAgency } from "@/lib/site/tenant";

export async function generateMetadata(): Promise<Metadata> {
  const tenant = await getAgency();
  if (!tenant) return { title: "Prywatność" };
  return agencyMeta({
    agency: tenant.agency,
    host: tenant.host,
    title: "Prywatność",
    path: "/prywatnosc",
  });
}

export default async function PrivacyPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  return renderEditableSitePage({ page: "privacy", searchParams });
}
