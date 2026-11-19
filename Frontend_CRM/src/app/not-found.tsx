import Link from "next/link";
import { copy } from "@/lib/i18n";
import { getServerLocale } from "@/lib/i18n/server";

/**
 * Gdy layout wywoła notFound() (nieznana subdomena / brak biura).
 * Nad `(public-site)/site/layout` — render bez szaty biura.
 */
export default async function RootNotFound() {
  const locale = await getServerLocale();
  const t = copy(locale, {
    pl: {
      title: "Nie znaleziono biura",
      body: "Subdomena nie jest przypisana do agencji, oferta jest niedostępna albo strona nie istnieje.",
      saasHome: "Strona główna SaaS",
    },
    en: {
      title: "Agency not found",
      body: "This subdomain is not linked to an agency, the listing is unavailable, or the page does not exist.",
      saasHome: "SaaS home",
    },
  });

  return (
    <div className="flex min-h-full flex-1 flex-col items-center justify-center bg-[#f6f4f0] px-4 py-20 text-center text-[#0c1f1a]">
      <p className="text-sm font-medium uppercase tracking-wider text-[#0c1f1a]/55">
        404
      </p>
      <h1 className="mt-3 font-[family-name:var(--font-heading,ui-sans-serif)] text-3xl font-semibold">
        {t.title}
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-[#0c1f1a]/65">
        {t.body}
      </p>
      <Link
        href="/"
        className="mt-8 rounded-lg bg-[#0c1f1a] px-5 py-3 text-sm font-medium text-[#f6f4f0] transition hover:opacity-90"
      >
        {t.saasHome}
      </Link>
    </div>
  );
}
