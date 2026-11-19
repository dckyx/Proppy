import { SaasSubpage } from "@/components/saas/SaasSubpage";
import Link from "next/link";
import { copy } from "@/lib/i18n";
import { getServerLocale } from "@/lib/i18n/server";

export default async function ProduktPage() {
  const locale = await getServerLocale();
  const t = copy(locale, {
    pl: {
      title: "Produkt Proppy",
      lead: "CRM i strona z ofertami dla biura nieruchomości.",
      p1: "W Proppy agenci prowadzą oferty, klientów, leady, kalendarz i umowy. Klienci przeglądają oferty na stronie biura i wysyłają zgłoszenia.",
      p2: "Każde biuro ma własną subdomenę, wygląd strony i oddzielne dane. Administrator zarządza zespołem, motywem strony i SEO w panelu CRM.",
      cta: "Napisz do nas →",
    },
    en: {
      title: "The Proppy product",
      lead: "CRM and a listings website for real estate agencies.",
      p1: "In Proppy agents manage listings, clients, leads, the calendar and contracts. Clients browse listings on the agency site and send enquiries.",
      p2: "Each agency has its own subdomain, site look and separate data. The admin manages the team, site theme and SEO in the CRM.",
      cta: "Contact us →",
    },
  });

  return (
    <SaasSubpage title={t.title} lead={t.lead}>
      <p>{t.p1}</p>
      <p>{t.p2}</p>
      <p className="pt-2">
        <Link
          href="/kontakt"
          className="font-semibold text-[#1e3a5f] underline-offset-4 hover:underline dark:text-[#9ec5e8]"
        >
          {t.cta}
        </Link>
      </p>
    </SaasSubpage>
  );
}
