import type { Metadata } from "next";
import { Bricolage_Grotesque, DM_Sans } from "next/font/google";
import { AnalyticsLoader } from "@/components/legal/AnalyticsLoader";
import { CookieNotice } from "@/components/legal/CookieNotice";
import { SaasFooter } from "@/components/saas/SaasFooter";
import { SaasHeader } from "@/components/saas/SaasHeader";
import { SaasThemeProvider } from "@/lib/platform/saas-theme";
import { saasMeta } from "@/lib/site/seo";

const saasDisplay = Bricolage_Grotesque({
  subsets: ["latin", "latin-ext"],
  variable: "--font-saas-display",
});

const saasSans = DM_Sans({
  subsets: ["latin", "latin-ext"],
  variable: "--font-saas-sans",
});

export const metadata: Metadata = saasMeta("Proppy");

export default function SaasLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SaasThemeProvider>
      <div
        className={`${saasDisplay.variable} ${saasSans.variable} flex min-h-full flex-1 flex-col bg-[#f7f8fa] font-[family-name:var(--font-saas-sans)] text-stone-900 transition-colors dark:bg-[#0b1322] dark:text-stone-50`}
      >
        <SaasHeader />
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6">
          {children}
        </main>
        <SaasFooter />
        <AnalyticsLoader />
        <CookieNotice policyHref="/polityka-cookies" variant="saas" />
      </div>
    </SaasThemeProvider>
  );
}
