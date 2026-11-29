"use client";

import { useState } from "react";
import Link from "next/link";
import { copy, useLocale } from "@/lib/i18n";

type TopicId =
  | "oferty"
  | "klienci"
  | "leady"
  | "dopasowania"
  | "kalendarz"
  | "umowy"
  | "powiadomienia"
  | "strona";

export default function FunkcjePage() {
  const { locale } = useLocale();
  const t = copy(locale, {
    pl: {
      title: "Funkcje",
      lead: "Wybierz temat z listy.",
      home: "← Strona główna",
      topics: [
        {
          id: "oferty",
          title: "Oferty nieruchomości",
          body: "Mieszkania, domy i działki dodajesz w jednym miejscu. Twoje ogłoszenia posiadają niezbędne dane, które idą za potrzebą klienta. Przygotowane są również pod eksporty na portale ogłoszeniowe.",
        },
        {
          id: "klienci",
          title: "Klienci i wymagania",
          body: "Co klient, to inne wymagania - ułatwiamy ten proces, porządkujemy potrzeby i Twoje oferty same znajdują potencjalnego kupca.",
        },
        {
          id: "leady",
          title: "Zgłoszenia ze strony",
          body: "Klient z ulicy? To nie problem! Nie musi dzwonić, kontaktuje się w kilka kliknięć.",
        },
        {
          id: "dopasowania",
          title: "Dopasowanie ofert do klientów",
          body: "Zautomatyzowany proces dopasowywania ofert. Wystarczy wybrać klienta i oferty dobierane są zgodnie z jego wymaganiami.",
        },
        {
          id: "kalendarz",
          title: "Kalendarz i spotkania",
          body: "Rozplanuj swoją pracę. Dostęp do kalendarza pomoże zorganizować Twój czas, jak i Twojego zespołu.",
        },
        {
          id: "umowy",
          title: "Umowy i prowizje",
          body: "Trzymaj umowy w bezpiecznym miejscu. To nie tylko CRM, jest to też Twoje archiwum.",
        },
        {
          id: "powiadomienia",
          title: "Powiadomienia",
          body: "Nowe zgłoszenie od klienta? Jesteś zawsze doinformowany!",
        },
        {
          id: "strona",
          title: "Strona internetowa biura",
          body: "Nie musisz tworzyć strony na nowo - my ją dostarczamy, ty możesz skonfigurować ją wedle własnych upodobań.",
        },
      ],
    },
    en: {
      title: "Features",
      lead: "Pick a topic from the list.",
      home: "← Home",
      topics: [
        {
          id: "oferty",
          title: "Property listings",
          body: "Add flats, houses and plots in one place. Your listings contain the essential details that respond to clients’ needs and are also prepared for export to property portals.",
        },
        {
          id: "klienci",
          title: "Clients and requirements",
          body: "Every client has different requirements — we make this process easier by organising your clients’ needs, allowing your listings to find a potential buyer on their own.",
        },
        {
          id: "leady",
          title: "Website enquiries",
          body: "A client found you on the street? No problem! They do not need to call — they can get in touch in just a few clicks.",
        },
        {
          id: "dopasowania",
          title: "Matching listings to clients",
          body: "An automated listing-matching process. Simply select a client, and listings will be matched according to their requirements.",
        },
        {
          id: "kalendarz",
          title: "Calendar and meetings",
          body: "Plan your work more effectively. Calendar access helps you organise both your time and that of your team.",
        },
        {
          id: "umowy",
          title: "Contracts and commissions",
          body: "Keep contracts in a secure place. This is more than a CRM — it is also your archive.",
        },
        {
          id: "powiadomienia",
          title: "Notifications",
          body: "A new enquiry from a client? You will always be kept informed!",
        },
        {
          id: "strona",
          title: "Agency website",
          body: "You do not need to create a new website — we provide it, and you can customise it to suit your preferences.",
        },
      ],
    },
  });

  const [activeId, setActiveId] = useState<TopicId>(t.topics[0].id as TopicId);
  const active = t.topics.find((topic) => topic.id === activeId) ?? t.topics[0];

  return (
    <article className="py-14 sm:py-20">
      <h1 className="max-w-2xl font-[family-name:var(--font-saas-display)] text-3xl font-semibold tracking-tight text-stone-900 sm:text-4xl dark:text-stone-50">
        {t.title}
      </h1>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-stone-500 dark:text-[#a9b6cc]">
        {t.lead}
      </p>

      <div className="mt-12 grid gap-8 lg:grid-cols-[minmax(0,14rem)_1fr] lg:gap-12">
        <ul className="flex flex-row gap-1 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:pb-0">
          {t.topics.map((topic) => {
            const selected = topic.id === activeId;
            return (
              <li key={topic.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveId(topic.id as TopicId)}
                  className={[
                    "w-full rounded-md px-3 py-2.5 text-left text-sm transition",
                    selected
                      ? "bg-[#1e3a5f] text-white dark:bg-[#9ec5e8] dark:text-stone-950"
                      : "text-stone-600 hover:bg-[#1e3a5f]/8 dark:text-[#a9b6cc] dark:hover:bg-[#1a2942]",
                  ].join(" ")}
                >
                  {topic.title}
                </button>
              </li>
            );
          })}
        </ul>

        <div className="min-h-[12rem] rounded-md bg-white p-6 ring-1 ring-[#1e3a5f]/10 dark:bg-[#131f35] dark:ring-[#9ec5e8]/15 sm:p-8">
          <h2 className="font-[family-name:var(--font-saas-display)] text-xl font-semibold tracking-tight text-stone-900 dark:text-stone-50">
            {active.title}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-stone-600 dark:text-[#a9b6cc]">
            {active.body}
          </p>
        </div>
      </div>

      <p className="mt-12">
        <Link
          href="/"
          className="text-sm text-stone-500 transition hover:text-[#1e3a5f] dark:hover:text-[#9ec5e8]"
        >
          {t.home}
        </Link>
      </p>
    </article>
  );
}
