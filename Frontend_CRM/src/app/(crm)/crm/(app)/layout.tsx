import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { DemoBanner } from "@/components/shared/DemoBanner";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import { AuthProvider } from "@/components/crm/auth/AuthProvider";
import { CrmShell } from "@/components/crm/shell/CrmShell";
import { ConfirmProvider, ToastProvider } from "@/components/crm/ui";
import { getCurrentUser } from "@/lib/auth/session";
import { CrmThemeProvider } from "@/lib/crm/theme-provider";
import { agencyMeta } from "@/lib/site/seo";
import { getTenantBootstrap } from "@/lib/site/tenant";
import { AgencyShell } from "@/lib/site/theme";

export async function generateMetadata(): Promise<Metadata> {
  const bootstrap = await getTenantBootstrap();
  if (!bootstrap) return { title: "Nie znaleziono biura" };
  return agencyMeta({
    agency: bootstrap.agency,
    host: bootstrap.host,
    title: "CRM",
    path: "/crm",
  });
}

export default async function CrmAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // layout CRM już robi notFound(), gdy nie ma biura
  const [bootstrap, user] = await Promise.all([
    getTenantBootstrap(),
    getCurrentUser(),
  ]);

  if (!bootstrap) {
    notFound();
  }

  if (!user) {
    redirect("/crm/login");
  }

  // hasło tymczasowe: CRM jest zablokowany, dopóki użytkownik nie ustawi własnego hasła
  if (user.must_change_password) {
    redirect("/crm/change-password");
  }

  return (
    <AgencyShell
      agency={bootstrap.agency}
      theme={bootstrap.theme}
      className="crm-smooth flex min-h-full flex-1 flex-col"
    >
      <CrmThemeProvider>
        <AuthProvider initialUser={user}>
          <ToastProvider>
            <ConfirmProvider>
              <ErrorBoundary title="Błąd panelu CRM">
                <DemoBanner show={bootstrap.agency.is_demo} />
                <CrmShell agency={bootstrap.agency}>{children}</CrmShell>
              </ErrorBoundary>
            </ConfirmProvider>
          </ToastProvider>
        </AuthProvider>
      </CrmThemeProvider>
    </AgencyShell>
  );
}
