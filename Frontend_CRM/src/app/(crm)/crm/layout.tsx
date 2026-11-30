import { notFound } from "next/navigation";
import { getTenantBootstrap } from "@/lib/site/tenant";

/** CRM działa tylko dla istniejącego biura */
export default async function CrmLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const bootstrap = await getTenantBootstrap();
  if (!bootstrap) notFound();
  return children;
}
