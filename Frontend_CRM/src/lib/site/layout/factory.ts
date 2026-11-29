/**
 * Domyślne style i treści modułów oraz tworzenie nowych modułów i stron.
 */

import { ContactModule, HeroModule, ModuleStyle, SiteModule, SiteModuleType, SitePages, TextModule } from "./model";
import { L } from "@/lib/site/localized";


/** Domyślny styl zależny od typu — hero na kolorze głównym itd. */
function defaultStyleFor(type: SiteModuleType): Required<ModuleStyle> {
  const base: Required<ModuleStyle> = {
    size: "medium",
    background: "none",
    padding: "none",
    align: "left",
    width: "normal",
    rounded: true,
    border: false,
  };
  switch (type) {
    case "hero":
      return { ...base, background: "primary", padding: "lg" };
    case "cta":
      return { ...base, background: "soft", padding: "md", border: true };
    case "contact":
      return { ...base, padding: "md", border: true };
    case "stats":
      return { ...base, background: "soft", padding: "md", align: "center" };
    case "text":
      return { ...base, width: "narrow" };
    default:
      return base;
  }
}

/** Styl modułu uzupełniony domyślnymi wartościami. */
export function resolveStyle(mod: SiteModule): Required<ModuleStyle> {
  return { ...defaultStyleFor(mod.type), ...(mod.style ?? {}) };
}

export function newModuleId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createModule(type: SiteModuleType): SiteModule {
  const id = newModuleId();
  const style = defaultStyleFor(type);
  switch (type) {
    case "hero":
      return {
        id,
        type,
        enabled: true,
        style,
        props: {
          eyebrow: L(""),
          headline: L("Oferty nieruchomości", "Property listings"),
          subline: L(
            "Aktualne oferty sprzedaży i wynajmu: mieszkania, domy i działki.",
            "Current sale and rental listings: apartments, houses and plots.",
          ),
          ctaPrimaryLabel: L("Przeglądaj oferty", "Browse listings"),
          ctaPrimaryHref: "/oferty",
          ctaSecondaryLabel: L("Kontakt", "Contact"),
          ctaSecondaryHref: "/kontakt",
        },
      };
    case "featured":
      return {
        id,
        type,
        enabled: true,
        style,
        props: {
          title: L("Wyróżnione oferty", "Featured listings"),
          subtitle: L(
            "Najnowsze oferty biura",
            "Latest listings from the agency",
          ),
          limit: 3,
          columns: 3,
        },
      };
    case "text":
      return {
        id,
        type,
        enabled: true,
        style,
        props: {
          title: L("O naszym biurze", "About our agency"),
          body: L(
            "Pośredniczymy w sprzedaży i wynajmie nieruchomości.",
            "We handle the sale and rental of properties.",
          ),
        },
      };
    case "image":
      return {
        id,
        type,
        enabled: true,
        style,
        props: {
          imageUrl: "",
          title: L("Zespół", "Team"),
          body: L(
            "Agenci pracujący na lokalnym rynku.",
            "Agents working on the local market.",
          ),
          imagePosition: "left",
          buttonLabel: L(""),
          buttonHref: "/o-nas",
        },
      };
    case "stats":
      return {
        id,
        type,
        enabled: true,
        style,
        props: {
          title: L(""),
          items: [
            {
              value: L("12+"),
              label: L("lat na rynku", "years on the market"),
            },
            {
              value: L("350"),
              label: L("sprzedanych nieruchomości", "properties sold"),
            },
            {
              value: L("98%"),
              label: L("zadowolonych klientów", "satisfied clients"),
            },
          ],
        },
      };
    case "cta":
      return {
        id,
        type,
        enabled: true,
        style,
        props: {
          title: L("Sprzedajesz lub wynajmujesz?", "Selling or renting?"),
          body: L(
            "Napisz do biura, a wrócimy z odpowiedzią.",
            "Write to the agency and we will get back to you.",
          ),
          buttonLabel: L("Formularz kontaktowy", "Contact form"),
          buttonHref: "/kontakt",
        },
      };
    case "contact":
      return {
        id,
        type,
        enabled: true,
        style,
        props: {
          title: L("Dane kontaktowe", "Contact details"),
          body: L("Odpowiadamy w dni robocze.", "We reply on business days."),
          showEmail: true,
          showPhone: true,
        },
      };
    case "listings":
      return {
        id,
        type,
        enabled: true,
        style,
        props: {
          title: L("Oferty", "Listings"),
          showCount: true,
          columns: 3,
          limit: 24,
          emptyText: L(
            "Nie znaleziono ofert. Zmień filtry lub wyczyść wyszukiwanie.",
            "No listings found. Change filters or clear the search.",
          ),
        },
      };
    case "filters":
      return {
        id,
        type,
        enabled: true,
        style,
        props: {
          title: L("Wyszukiwanie", "Search"),
          description: L(
            "Filtruj oferty po typie, mieście i cenie. Zamiast miasta możesz wskazać obszar na mapie.",
            "Filter listings by type, city and price. You can pick an area on the map instead of the city.",
          ),
        },
      };
    case "team":
      return {
        id,
        type,
        enabled: true,
        style,
        props: {
          title: L("Nasz zespół", "Our team"),
          subtitle: L(
            "Poznaj osoby, które zajmą się Twoją nieruchomością.",
            "Meet the people who will take care of your property.",
          ),
          showContacts: true,
        },
      };
    case "map":
      return {
        id,
        type,
        enabled: true,
        style,
        props: { openByDefault: false },
      };
  }
}

/** Domyślna strona ofert = dotychczasowy układ (mapa, filtry, wyniki). */
function defaultOffersModules(): SiteModule[] {
  return [
    createModule("map"),
    createModule("filters"),
    createModule("listings"),
  ];
}

/** Domyślny układ = dotychczasowa strona główna. */
function defaultHomepageModules(agencyName?: string): SiteModule[] {
  const hero = createModule("hero") as HeroModule;
  hero.props.eyebrow = L(agencyName || "");
  return [hero, createModule("featured"), createModule("cta")];
}

function defaultAboutModules(agencyName?: string): SiteModule[] {
  const name = agencyName || "Nasze biuro";
  const text = createModule("text") as TextModule;
  text.props.title = L("O nas", "About us");
  text.props.body = L(
    `${name} to biuro nieruchomości.\n\n` +
      "Zajmujemy się sprzedażą i wynajmem mieszkań, domów oraz działek.\n\n" +
      "Na stronie są aktualne oferty biura. Jeśli szukasz czegoś konkretnego, napisz lub zadzwoń.",
    `${name} is a real estate agency.\n\n` +
      "We handle the sale and rental of apartments, houses and plots.\n\n" +
      "The agency's current listings are on this site. If you are looking for something specific, write or call.",
  );
  return [text, createModule("contact")];
}

function defaultContactModules(): SiteModule[] {
  const contact = createModule("contact") as ContactModule;
  contact.props.title = L("Kontakt", "Contact");
  contact.props.body = L(
    "Napisz lub zadzwoń. Odpowiadamy w dni robocze.",
    "Write or call. We reply on business days.",
  );
  contact.style = {
    ...defaultStyleFor("contact"),
    width: "narrow",
    align: "center",
    padding: "lg",
  };
  return [contact];
}

function defaultPrivacyModules(agencyName?: string): SiteModule[] {
  const name = agencyName || "Biuro";
  const text = createModule("text") as TextModule;
  text.props.title = L("Polityka prywatności", "Privacy policy");
  text.props.body = L(
    `Administratorem danych jest ${name}.\n\n` +
      "Dane z formularza kontaktowego / leadu (imię, e-mail, telefon, wiadomość) " +
      "są przetwarzane w celu odpowiedzi na zapytanie i prowadzenia procesu sprzedaży lub wynajmu.\n\n" +
      "Masz prawo dostępu do swoich danych, ich sprostowania, usunięcia lub ograniczenia przetwarzania. " +
      "W sprawach związanych z ochroną danych skontaktuj się z biurem.",
    `The data controller is ${name}.\n\n` +
      "Data from the contact / lead form (name, email, phone, message) " +
      "is processed to respond to your enquiry and to run the sale or rental process.\n\n" +
      "You have the right to access, rectify, erase or restrict processing of your data. " +
      "For privacy matters, please contact the agency.",
  );
  return [text];
}

export function defaultSitePages(agencyName?: string): SitePages {
  return {
    home: defaultHomepageModules(agencyName),
    offers: defaultOffersModules(),
    about: defaultAboutModules(agencyName),
    team: [createModule("team")],
    contact: defaultContactModules(),
    privacy: defaultPrivacyModules(agencyName),
  };
}

/** Migracja pól tekstowych do { pl, en }. */
