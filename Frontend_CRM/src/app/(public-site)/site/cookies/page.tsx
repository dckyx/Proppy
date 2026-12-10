import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CookiePolicy } from "@/components/legal/CookiePolicy";
import { getServerLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n";
import { agencyMeta } from "@/lib/site/seo";
import { getAgency } from "@/lib/site/tenant";

export async function generateMetadata(): Promise<Metadata> {
  const tenant = await getAgency();
  const title = translate(await getServerLocale(), "public.cookiePolicy");
  if (!tenant) return { title };
  return agencyMeta({
    agency: tenant.agency,
    host: tenant.host,
    title,
    path: "/cookies",
  });
}

export default async function CookiesPage() {
  const tenant = await getAgency();
  if (!tenant) notFound();
  const locale = await getServerLocale();
  const { agency } = tenant;
  const details = [
    agency.address?.trim(),
    agency.nip?.trim() ? `NIP ${agency.nip.trim()}` : "",
    agency.email?.trim(),
    agency.phone?.trim(),
  ].filter(Boolean) as string[];
  return (
    <article className="mx-auto max-w-2xl space-y-4 text-sm leading-relaxed text-foreground/80">
      <h1 className="font-heading text-2xl font-semibold text-primary">
        {locale === "pl" ? "Polityka plików cookie" : "Cookie policy"}
      </h1>
      <CookiePolicy
        locale={locale}
        variant="site"
        platform={false}
        maps
        privacyHref="/prywatnosc"
        controller={{
          name: agency.name,
          details,
          site: `${tenant.host}/cookies`,
        }}
      />
    </article>
  );
}
