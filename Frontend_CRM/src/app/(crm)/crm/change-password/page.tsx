import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ChangePasswordForm } from "@/components/crm/auth/ChangePasswordForm";
import { getCurrentUser } from "@/lib/auth/session";
import { getTenantBootstrap } from "@/lib/site/tenant";
import { AgencyShell } from "@/lib/site/theme";

export const metadata: Metadata = { title: "Ustaw hasło" };

export default async function CrmChangePasswordPage() {
  const [bootstrap, user] = await Promise.all([
    getTenantBootstrap(),
    getCurrentUser(),
  ]);

  if (!bootstrap) redirect("/crm/login");
  if (!user) redirect("/crm/login");
  // hasło jest już ustawione, więc nie ma po co tu być
  if (!user.must_change_password) redirect("/crm/dashboard");

  return (
    <AgencyShell
      agency={bootstrap.agency}
      theme={bootstrap.theme}
      className="flex min-h-full flex-1 flex-col items-center justify-center bg-[color-mix(in_oklab,var(--agency-muted)_70%,var(--agency-background))] px-4 py-12 text-foreground"
    >
      <ChangePasswordForm agencyName={bootstrap.agency?.name ?? "CRM"} />
    </AgencyShell>
  );
}
