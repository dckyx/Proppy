/**
 * Etykiety ofert — proste mapy PL/EN.
 */
import { copy, DEFAULT_LOCALE, LOCALE_TAG, type Locale } from "@/lib/i18n";
import type { PropertyStatus, PropertyType, TransactionType } from "@/types";

const TYPE = {
  pl: { flat: "Mieszkanie", house: "Dom", plot: "Działka" },
  en: { flat: "Apartment", house: "House", plot: "Plot" },
} as const satisfies Record<Locale, Record<PropertyType, string>>;

const TRANSACTION = {
  pl: { sale: "Sprzedaż", rent: "Wynajem", lease: "Dzierżawa" },
  en: { sale: "Sale", rent: "Rent", lease: "Lease" },
} as const satisfies Record<Locale, Record<TransactionType, string>>;

const STATUS = {
  pl: {
    draft: "Szkic",
    active: "Aktywna",
    reserved: "Rezerwacja",
    sold: "Sprzedana",
    rented: "Wynajęta",
    archived: "Archiwum",
  },
  en: {
    draft: "Draft",
    active: "Active",
    reserved: "Reserved",
    sold: "Sold",
    rented: "Rented",
    archived: "Archived",
  },
} as const satisfies Record<Locale, Record<PropertyStatus, string>>;

const STATUS_ACTION = {
  pl: {
    draft: "Cofnij do szkicu",
    active: "Aktywuj",
    reserved: "Rezerwuj",
    sold: "Sprzedana",
    rented: "Wynajęta",
    archived: "Archiwizuj",
  },
  en: {
    draft: "Revert to draft",
    active: "Activate",
    reserved: "Reserve",
    sold: "Mark sold",
    rented: "Mark rented",
    archived: "Archive",
  },
} as const satisfies Record<Locale, Record<PropertyStatus, string>>;

const DOC_CATEGORY = {
  pl: {
    floor_plan: "Rzuty",
    energy_cert: "Świadectwo energetyczne",
    land_register: "Księga wieczysta",
    mpzp: "MPZP",
    wz: "Warunki zabudowy",
    other: "Inne",
  },
  en: {
    floor_plan: "Floor plans",
    energy_cert: "Energy certificate",
    land_register: "Land register",
    mpzp: "Local plan (MPZP)",
    wz: "Zoning decision (WZ)",
    other: "Other",
  },
} as const;

export const STATUS_ORDER: PropertyStatus[] = [
  "draft",
  "active",
  "reserved",
  "sold",
  "rented",
  "archived",
];

/** Domyślnie PL — kompatybilność ze starymi importami. */
export const PROPERTY_TYPE_LABELS = TYPE.pl;
export const TRANSACTION_LABELS = TRANSACTION.pl;
export const STATUS_LABELS = STATUS.pl;
export const STATUS_ACTIONS = STATUS_ACTION.pl;
export const DOC_CATEGORY_LABELS: Record<string, string> = {
  ...DOC_CATEGORY.pl,
};

export function propertyTypeLabels(locale: Locale = DEFAULT_LOCALE) {
  return copy(locale, TYPE);
}
export function transactionLabels(locale: Locale = DEFAULT_LOCALE) {
  return copy(locale, TRANSACTION);
}
export function statusLabels(locale: Locale = DEFAULT_LOCALE) {
  return copy(locale, STATUS);
}
export function statusActions(locale: Locale = DEFAULT_LOCALE) {
  return copy(locale, STATUS_ACTION);
}
export function docCategoryLabels(locale: Locale = DEFAULT_LOCALE) {
  return copy(locale, DOC_CATEGORY) as Record<string, string>;
}

export function formatPrice(
  price: number,
  currency = "PLN",
  locale: Locale = DEFAULT_LOCALE,
): string {
  try {
    return new Intl.NumberFormat(LOCALE_TAG[locale], {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(price);
  } catch {
    return `${price.toLocaleString(LOCALE_TAG[locale])} ${currency}`;
  }
}

export function statusTone(status: string): string {
  switch (status) {
    case "active":
      return "bg-emerald-500/10 text-emerald-800";
    case "reserved":
      return "bg-amber-500/10 text-amber-900";
    case "sold":
    case "rented":
      return "bg-sky-500/10 text-sky-900";
    case "archived":
      return "bg-foreground/8 text-foreground/55";
    case "draft":
    default:
      return "bg-primary/8 text-primary";
  }
}
