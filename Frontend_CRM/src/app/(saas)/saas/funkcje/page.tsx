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
          body: "Mieszkania, domy i działki dodajesz w jednym miejscu. Oferta ma opis, cenę, zdjęcia i status, np. aktywna lub sprzedana.",
        },
        {
          id: "klienci",
          title: "Klienci i wymagania",
          body: "Kupujących i sprzedających zapisujesz razem z wymaganiami: lokalizacją, budżetem i metrażem.",
        },
        {
          id: "leady",
          title: "Zgłoszenia ze strony",
          body: "Wiadomość wysłana ze strony biura trafia do panelu. Możesz przypisać ją agentowi.",
        },
        {
          id: "dopasowania",
          title: "Dopasowanie ofert do klientów",
          body: "System porównuje wymagania klienta z dostępnymi ofertami i podaje wynik zgodności w procentach.",
        },
        {
          id: "kalendarz",
          title: "Kalendarz i spotkania",
          body: "Prezentacje, oględziny i zadania są w jednym kalendarzu biura.",
        },
        {
          id: "umowy",
          title: "Umowy i prowizje",
          body: "Umowy pośrednictwa z prowizją, datami i plikiem PDF.",
        },
        {
          id: "powiadomienia",
          title: "Powiadomienia",
          body: "Nowe zgłoszenia i zbliżające się spotkania pojawiają się w panelu.",
        },
        {
          id: "strona",
          title: "Strona internetowa biura",
          body: "Biuro dostaje stronę z ofertami we własnych kolorach. Oferty z CRM są na niej widoczne dla klientów.",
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
          body: "Flats, houses and plots are added in one place. A listing has a description, price, photos and a status, e.g. active or sold.",
        },
        {
          id: "klienci",
          title: "Clients and requirements",
          body: "Buyers and sellers are saved with their requirements: location, budget and size.",
        },
        {
          id: "leady",
          title: "Website enquiries",
          body: "A message sent from the agency site goes to the dashboard. You can assign it to an agent.",
        },
        {
          id: "dopasowania",
          title: "Matching listings to clients",
          body: "The system compares client requirements with available listings and gives a match score in percent.",
        },
        {
          id: "kalendarz",
          title: "Calendar and meetings",
          body: "Viewings, appointments and tasks are in one agency calendar.",
        },
        {
          id: "umowy",
          title: "Contracts and commissions",
          body: "Brokerage contracts with commission, dates and a PDF file.",
        },
        {
          id: "powiadomienia",
          title: "Notifications",
          body: "New enquiries and upcoming meetings show up in the dashboard.",
        },
        {
          id: "strona",
          title: "Agency website",
          body: "The agency gets a listings site in its own colours. Listings from the CRM are visible there to clients.",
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
