import { SaasSubpage } from "@/components/saas/SaasSubpage";
import { copy } from "@/lib/i18n";
import { getServerLocale } from "@/lib/i18n/server";

export const metadata = { title: "Polityka prywatności" };

export default async function Page() {
  const locale = await getServerLocale();
  const t = copy(locale, {
    pl: {
      title: "Polityka prywatności",
      lead: "Krótko o tym, jak Proppy przetwarza dane.",
      sections: [
        ["Administrator", "Zespół projektu Proppy CRM, kontakt: kontakt@proppy-crm.tech."],
        ["Jakie dane i po co", "Z formularza kontaktowego: imię i nazwisko, nazwa biura, e-mail, telefon, wiadomość. Używamy ich do odpowiedzi na zapytanie i założenia konta biura (art. 6 ust. 1 lit. b i f RODO). Adres IP w logach i limitach żądań służy bezpieczeństwu serwisu (art. 6 ust. 1 lit. f)."],
        ["Analityka", "Tylko po Twojej zgodzie (art. 6 ust. 1 lit. a) na stronie głównej działa Microsoft Clarity: statystyki, mapy kliknięć i nagrania sesji, z maskowaniem pól formularzy i bez paneli CRM. Dane do 25 miesięcy, możliwy transfer poza EOG. Zgodę wycofasz ikoną cookies w lewym dolnym rogu."],
        ["Dane klientów biur", "Dane klientów w CRM administrują biura; Proppy jest wobec nich podmiotem przetwarzającym."],
        ["Odbiorcy i przechowywanie", "Hosting, poczta, Cloudflare i Microsoft (analityka, za zgodą). Zapytania kontaktowe przechowujemy do załatwienia sprawy, maksymalnie 24 miesiące."],
        ["Twoje prawa", "Dostęp, sprostowanie, usunięcie, ograniczenie, sprzeciw, wycofanie zgody oraz skarga do Prezesa UODO. Napisz na kontakt@proppy-crm.tech."],
        ["Cookies", "Szczegóły w Polityce cookies."],
      ] as [string, string][],
      updated: "Ostatnia aktualizacja: listopad 2026.",
    },
    en: {
      title: "Privacy policy",
      lead: "In short, how Proppy processes data.",
      sections: [
        ["Controller", "The Proppy CRM project team, contact: kontakt@proppy-crm.tech."],
        ["Data and purpose", "From the contact form: name, agency name, email, phone, message. We use it to answer your enquiry and set up an agency account (GDPR art. 6(1)(b) and (f)). IP addresses in logs and rate limits keep the service secure (art. 6(1)(f))."],
        ["Analytics", "Only with your consent (art. 6(1)(a)), Microsoft Clarity runs on the home page: statistics, click maps and session recordings, with form fields masked and CRM panels excluded. Data kept up to 25 months, possible transfer outside the EEA. Withdraw consent with the cookie icon at the bottom left."],
        ["Agency clients' data", "Clients' data in the CRM is controlled by the agencies; Proppy is their processor."],
        ["Recipients and retention", "Hosting, email, Cloudflare and Microsoft (analytics, with consent). Contact enquiries are kept until resolved, at most 24 months."],
        ["Your rights", "Access, rectification, erasure, restriction, objection, withdrawing consent and a complaint to the supervisory authority. Write to kontakt@proppy-crm.tech."],
        ["Cookies", "Details in the Cookie policy."],
      ] as [string, string][],
      updated: "Last updated: November 2026.",
    },
  });
  return (
    <SaasSubpage title={t.title} lead={t.lead}>
      {t.sections.map(([h, body]) => (
        <section key={h} className="space-y-2">
          <h2 className="text-lg font-semibold text-stone-900 dark:text-stone-50">{h}</h2>
          <p>{body}</p>
        </section>
      ))}
      <p className="text-sm text-stone-500">{t.updated}</p>
    </SaasSubpage>
  );
}
