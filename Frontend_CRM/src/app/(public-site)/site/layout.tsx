import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DemoBanner } from "@/components/DemoBanner";
import { ContactStrip } from "@/components/site/ContactStrip";
import { PublicFooter } from "@/components/site/PublicFooter";
import { PublicHeader } from "@/components/site/PublicHeader";
import { agencyMeta } from "@/lib/seo";
import { getTenantBootstrap } from "@/lib/tenant";
import { AgencyShell } from "@/lib/theme";

export async function generateMetadata(): Promise<Metadata> {
  const bootstrap = await getTenantBootstrap();
  if (!bootstrap) return { title: "Biuro nieruchomości" };
  return agencyMeta({
    agency: bootstrap.agency,
    host: bootstrap.host,
  });
}

export default async function PublicSiteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const bootstrap = await getTenantBootstrap();
  if (!bootstrap) notFound();

  return (
    <AgencyShell
      agency={bootstrap.agency}
      theme={bootstrap.theme}
      className="site-smooth flex min-h-full flex-1 flex-col overflow-x-clip bg-background font-sans text-foreground"
    >
      <DemoBanner show={bootstrap.agency.is_demo} />
      <ContactStrip agency={bootstrap.agency} />
      <PublicHeader agency={bootstrap.agency} />
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {children}
      </div>
      <PublicFooter agency={bootstrap.agency} />
    </AgencyShell>
  );
}
