import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTenantBootstrap } from "@/lib/site/tenant";

/** Panel CRM nie jest indeksowany (nagłówek X-Robots-Tag dodaje też proxy) */
export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
};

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
