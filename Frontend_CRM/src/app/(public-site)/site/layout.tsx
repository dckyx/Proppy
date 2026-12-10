import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, permanentRedirect } from "next/navigation";
import { CookieNotice } from "@/components/legal/CookieNotice";
import { DemoBanner } from "@/components/shared/DemoBanner";
import { ContactStrip } from "@/components/site/layout/ContactStrip";
import { PublicFooter } from "@/components/site/layout/PublicFooter";
import { PublicHeader } from "@/components/site/layout/PublicHeader";
import { translate } from "@/lib/i18n";
import { getServerLocale } from "@/lib/i18n/server";
import { agencyMeta } from "@/lib/site/seo";
import { TENANT_HEADERS } from "@/lib/core/host";
import { getTenantBootstrap } from "@/lib/site/tenant";
import { AgencyShell } from "@/lib/site/theme";

export async function generateMetadata(): Promise<Metadata> {
  const bootstrap = await getTenantBootstrap();
  if (!bootstrap) {
    return {
      title: translate(await getServerLocale(), "public.metaFallback"),
      robots: "noindex,nofollow",
    };
  }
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
  const locale = await getServerLocale();

  // własna domena: każdy inny adres strony przekierowujemy na główny, żeby nie robić duplikatów w wyszukiwarkach
  const canonical = bootstrap.agency.canonical_host;
  const currentHost = bootstrap.host.split(":")[0].toLowerCase();
  if (canonical && currentHost !== canonical.toLowerCase()) {
    const path = (await headers()).get(TENANT_HEADERS.path) ?? "/";
    const local =
      currentHost === "localhost" || currentHost.endsWith(".localhost");
    permanentRedirect(`${local ? "http" : "https"}://${canonical}${path}`);
  }

  return (
    <AgencyShell
      agency={bootstrap.agency}
      theme={bootstrap.theme}
      className="site-smooth flex min-h-full flex-1 flex-col overflow-x-clip bg-background font-sans text-foreground"
    >
      <DemoBanner show={bootstrap.agency.is_demo} locale={locale} />
      <ContactStrip agency={bootstrap.agency} />
      <PublicHeader agency={bootstrap.agency} />
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {children}
      </div>
      <PublicFooter agency={bootstrap.agency} />
      <CookieNotice policyHref="/cookies" />
    </AgencyShell>
  );
}
