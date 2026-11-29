import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CrmLoginForm } from "@/components/crm/auth/CrmLoginForm";
import { getCurrentUser } from "@/lib/auth/session";
import { agencyMeta } from "@/lib/site/seo";
import { getTenantBootstrap } from "@/lib/site/tenant";
import { AgencyShell } from "@/lib/site/theme";

export async function generateMetadata(): Promise<Metadata> {
  const bootstrap = await getTenantBootstrap();
  if (!bootstrap) return { title: "Nie znaleziono biura" };
  return agencyMeta({
    agency: bootstrap.agency,
    host: bootstrap.host,
    title: "Logowanie",
    path: "/crm/login",
  });
}

export default async function CrmLoginPage() {
  // Layout CRM już robi notFound() gdy brak tenanta.
  const bootstrap = (await getTenantBootstrap())!;

  // Już zalogowany: zostajemy przy bieżącym użytkowniku zamiast pokazywać
  // formularz. Martwy token albo niedostępne API → zwykły formularz logowania.
  const user = await getCurrentUser().catch(() => null);
  if (user) {
    redirect(
      user.must_change_password ? "/crm/change-password" : "/crm/dashboard",
    );
  }

  return (
    <AgencyShell
      agency={bootstrap.agency}
      theme={bootstrap.theme}
      className="flex min-h-full flex-1 flex-col items-center justify-center bg-[color-mix(in_oklab,var(--agency-muted)_70%,var(--agency-background))] px-4 py-12 text-foreground"
    >
      <Suspense
        fallback={<div className="text-sm text-foreground/50">Ładowanie…</div>}
      >
        <CrmLoginForm agency={bootstrap.agency} />
      </Suspense>
    </AgencyShell>
  );
}
