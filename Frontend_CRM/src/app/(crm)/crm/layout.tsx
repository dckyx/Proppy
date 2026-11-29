import { notFound } from "next/navigation";
import { getTenantBootstrap } from "@/lib/site/tenant";

/**
 * CRM tylko dla istniejącego tenanta.
 * Middleware traktuje każdą poprawną subdomenę jako biuro — tu
 * weryfikujemy bootstrap z API (jak na stronie publicznej).
 */
export default async function CrmLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const bootstrap = await getTenantBootstrap();
  if (!bootstrap) notFound();
  return children;
}
