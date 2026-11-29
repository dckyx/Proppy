import Link from "next/link";
import { SaasSubpage } from "@/components/saas/SaasSubpage";
import { copy } from "@/lib/i18n";
import { getServerLocale } from "@/lib/i18n/server";

export default async function CennikPage() {
  const locale = await getServerLocale();
  const t = copy(locale, {
    pl: {
      title: "Cennik",
      lead: "Dwa plany.",
      createOffice: "Załóż biuro",
      plans: [
        {
          name: "Start",
          price: "0 zł",
          note: "Dla małych biur",
          points: ["Panel CRM", "Strona ofertowa biura", "Do 50 ofert"],
        },
        {
          name: "Biuro",
          price: "Wkrótce",
          note: "Dla większych zespołów",
          points: ["Wielu agentów", "Bez limitu ofert", "Wsparcie"],
        },
      ],
    },
    en: {
      title: "Pricing",
      lead: "Two plans.",
      createOffice: "Create your agency",
      plans: [
        {
          name: "Start",
          price: "€0",
          note: "For small agencies",
          points: [
            "CRM dashboard",
            "Agency listings site",
            "Up to 50 listings",
          ],
        },
        {
          name: "Agency",
          price: "Coming soon",
          note: "For larger teams",
          points: ["Multiple agents", "Unlimited listings", "Support"],
        },
      ],
    },
  });

  return (
    <SaasSubpage title={t.title} lead={t.lead}>
      <div className="grid gap-4 sm:grid-cols-2">
        {t.plans.map((plan) => (
          <div
            key={plan.name}
            className="rounded-md bg-white p-6 ring-1 ring-[#1e3a5f]/10 dark:bg-[#131f35] dark:ring-[#9ec5e8]/15"
          >
            <p className="text-sm font-medium text-stone-500 dark:text-[#8493ad]">{plan.name}</p>
            <p className="mt-2 font-[family-name:var(--font-saas-display)] text-2xl font-semibold text-stone-900 dark:text-stone-50">
              {plan.price}
            </p>
            <p className="mt-1 text-sm text-stone-500 dark:text-[#8493ad]">{plan.note}</p>
            <ul className="mt-5 space-y-2 text-sm text-stone-600 dark:text-[#a9b6cc]">
              {plan.points.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="pt-2">
        <Link
          href="/signup"
          className="inline-block rounded-md bg-[#1e3a5f] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#16304f] dark:bg-[#9ec5e8] dark:text-stone-950 dark:hover:bg-white"
        >
          {t.createOffice}
        </Link>
      </p>
    </SaasSubpage>
  );
}
