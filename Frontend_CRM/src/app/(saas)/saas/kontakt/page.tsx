import { ContactForm } from "@/components/saas/ContactForm";
import { SaasSubpage } from "@/components/saas/SaasSubpage";
import { copy } from "@/lib/i18n";
import { getServerLocale } from "@/lib/i18n/server";

export default async function KontaktSaasPage() {
  const locale = await getServerLocale();
  const t = copy(locale, {
    pl: {
      title: "Kontakt",
      lead: "Chcesz założyć biuro w Proppy albo zobaczyć demo? Napisz do nas.",
      p2: "Konta biur zakładamy sami po krótkim kontakcie. Odpowiadamy w dni robocze.",
      mail: "Wolisz maila?",
    },
    en: {
      title: "Contact",
      lead: "Want to set up your agency in Proppy or see a demo? Write to us.",
      p2: "We create agency accounts ourselves after a short chat. We reply on business days.",
      mail: "Prefer email?",
    },
  });

  return (
    <SaasSubpage title={t.title} lead={t.lead}>
      <p>{t.p2}</p>
      <div className="max-w-2xl">
        <ContactForm />
      </div>
      <p className="text-sm">
        {t.mail}{" "}
        <a
          href="mailto:kontakt@proppy-crm.tech"
          className="font-medium text-stone-900 underline-offset-4 hover:underline dark:text-stone-50"
        >
          kontakt@proppy-crm.tech
        </a>
      </p>
    </SaasSubpage>
  );
}
