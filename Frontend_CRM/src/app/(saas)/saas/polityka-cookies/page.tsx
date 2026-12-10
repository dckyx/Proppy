import { CookiePolicy } from "@/components/legal/CookiePolicy";
import { SaasSubpage } from "@/components/saas/SaasSubpage";
import { ROOT_DOMAIN } from "@/lib/core/config";
import { getServerLocale } from "@/lib/i18n/server";

export const metadata = { title: "Polityka cookies" };

export default async function Page() {
  const locale = await getServerLocale();
  return (
    <SaasSubpage title={locale === "pl" ? "Polityka plików cookie" : "Cookie policy"}>
      <CookiePolicy
        locale={locale}
        variant="saas"
        platform
        maps={false}
        privacyHref="/polityka-prywatnosci"
        controller={{
          name: "Proppy CRM (zespół projektu)",
          details: ["kontakt@proppy-crm.tech"],
          site: `${ROOT_DOMAIN}/polityka-cookies`,
        }}
      />
    </SaasSubpage>
  );
}
