"use client";

import { CompanyMarquee } from "@/components/saas/CompanyMarquee";
import { Closing } from "@/components/saas/home/Closing";
import { Gallery } from "@/components/saas/home/Gallery";
import { ScrollHero } from "@/components/saas/home/ScrollHero";
import { Statement } from "@/components/saas/home/Statement";
import { Story } from "@/components/saas/home/Story";
import { SHOTS } from "@/components/saas/ShotFrame";
import { copy, useLocale } from "@/lib/i18n";

export function SaasHome() {
  const { locale } = useLocale();
  const t = copy(locale, {
    pl: {
      hero: {
        title: "CRM dla biur nieruchomości",
        // placeholder zachowany do czasu docelowego tekstu
        lead: "Lorem ipsum dolor sit amet, consectetur adipiscing elit. In nec risus in purus vestibulum finibus et id leo. Nullam nisi turpis, gravida nec purus consequat.",
        ctaStart: "Napisz do nas",
        ctaFeatures: "Zobacz funkcje",
        caption: "Pulpit CRM",
      },
      statement:
        "Panel dla zespołu. Strona dla klientów. Jedno miejsce na oferty, klientów i spotkania.",
      story: {
        eyebrow: "Produkt",
        title: "Cała praca biura w jednym miejscu.",
        items: [
          {
            title: "Oferty",
            body: "Mieszkania, domy i działki w jednym miejscu: opis, cena, zdjęcia i status.",
            src: SHOTS.listings,
          },
          {
            title: "Klienci i dopasowania",
            body: "Wymagania klientów porównane z ofertami, z wynikiem zgodności w procentach.",
            src: SHOTS.matches,
          },
          {
            title: "Kalendarz",
            body: "Prezentacje, oględziny i zadania całego zespołu w jednym kalendarzu.",
            src: SHOTS.calendar,
          },
          {
            title: "Strona biura",
            body: "Klienci oglądają oferty na stronie biura, a zgłoszenia trafiają prosto do panelu.",
            src: SHOTS.publicSite,
          },
        ],
      },
      gallery: {
        title: "Wszystko, czego potrzebuje biuro.",
        items: [
          { caption: "Pulpit CRM", src: SHOTS.dashboard },
          { caption: "Lista ofert", src: SHOTS.listings },
          { caption: "Dopasowania klientów", src: SHOTS.matches },
          { caption: "Kalendarz", src: SHOTS.calendar },
          { caption: "Strona biura", src: SHOTS.publicSite },
        ],
      },
      closing: {
        benefitsTitle: "Co daje Proppy",
        benefits: [
          {
            title: "Wszystko w jednym panelu",
            body: "Oferty, klienci, spotkania i umowy są w jednym miejscu.",
          },
          {
            title: "Strona biura",
            body: "Klienci oglądają oferty na stronie biura, a zgłoszenia trafiają do panelu.",
          },
          {
            title: "Osobne dane biur",
            body: "Każde biuro ma własne konto. Agenci widzą tylko dane swojego biura.",
          },
        ],
        ctaTitle: "Porozmawiajmy o Twoim biurze.",
        ctaLead: "Napisz do nas. Założymy konto i pomożemy w starcie.",
        ctaContact: "Napisz do nas",
        ctaFeatures: "Zobacz funkcje",
      },
    },
    en: {
      hero: {
        title: "CRM for real estate agencies",
        lead: "Manage listings and clients in one place. Show them on your agency's own website.",
        ctaStart: "Contact us",
        ctaFeatures: "See features",
        caption: "CRM dashboard",
      },
      statement:
        "A dashboard for your team. A website for your clients. One place for listings, clients and meetings.",
      story: {
        eyebrow: "Product",
        title: "Your agency's whole workflow in one place.",
        items: [
          {
            title: "Listings",
            body: "Flats, houses and plots in one place: description, price, photos and status.",
            src: SHOTS.listings,
          },
          {
            title: "Clients and matching",
            body: "Client requirements compared with listings, with a match percentage.",
            src: SHOTS.matches,
          },
          {
            title: "Calendar",
            body: "Viewings, inspections and tasks for the whole team in one calendar.",
            src: SHOTS.calendar,
          },
          {
            title: "Agency website",
            body: "Clients browse listings on the agency site and their enquiries go straight to the dashboard.",
            src: SHOTS.publicSite,
          },
        ],
      },
      gallery: {
        title: "Everything an agency needs.",
        items: [
          { caption: "CRM dashboard", src: SHOTS.dashboard },
          { caption: "Listings", src: SHOTS.listings },
          { caption: "Client matching", src: SHOTS.matches },
          { caption: "Calendar", src: SHOTS.calendar },
          { caption: "Agency website", src: SHOTS.publicSite },
        ],
      },
      closing: {
        benefitsTitle: "What Proppy gives you",
        benefits: [
          {
            title: "Everything in one dashboard",
            body: "Listings, clients, meetings and contracts are in one place.",
          },
          {
            title: "Agency website",
            body: "Clients browse listings on the agency site, and their enquiries go to the dashboard.",
          },
          {
            title: "Separate agency data",
            body: "Each agency has its own account. Agents only see their own agency's data.",
          },
        ],
        ctaTitle: "Let's talk about your agency.",
        ctaLead:
          "Write to us. We will set up the account and help you get started.",
        ctaContact: "Contact us",
        ctaFeatures: "See features",
      },
    },
  });

  return (
    // nagłówek zajmuje 72px w układzie; hero zaczyna się pod nim
    <div className="-mt-[72px]">
      <ScrollHero t={t.hero} />
      <div className="relative left-1/2 w-screen max-w-[100vw] -translate-x-1/2">
        <CompanyMarquee />
      </div>
      <Statement text={t.statement} />
      <Story t={t.story} />
      <Gallery t={t.gallery} />
      <Closing t={t.closing} />
    </div>
  );
}
