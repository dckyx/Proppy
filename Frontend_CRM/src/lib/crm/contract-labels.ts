/** Etykiety umów — mapy PL/EN. */

import { copy, DEFAULT_LOCALE, LOCALE_TAG, type Locale } from "@/lib/i18n";
import type {
  CommissionType,
  ContractClientRole,
  ContractStatus,
  ContractType,
} from "@/types/crm";

const TYPE = {
  pl: {
    exclusive: "Wyłączność",
    open: "Otwarta",
    rent: "Wynajem",
    other: "Inna",
  },
  en: { exclusive: "Exclusive", open: "Open", rent: "Rent", other: "Other" },
} as const satisfies Record<Locale, Record<ContractType, string>>;

const ROLE = {
  pl: { buyer: "Kupujący", seller: "Sprzedający" },
  en: { buyer: "Buyer", seller: "Seller" },
} as const satisfies Record<Locale, Record<ContractClientRole, string>>;

const COMMISSION = {
  pl: { percent: "Procent", fixed: "Kwota stała" },
  en: { percent: "Percent", fixed: "Fixed amount" },
} as const satisfies Record<Locale, Record<CommissionType, string>>;

const STATUS = {
  pl: {
    draft: "Szkic",
    active: "Aktywna",
    completed: "Zakończona",
    cancelled: "Anulowana",
  },
  en: {
    draft: "Draft",
    active: "Active",
    completed: "Completed",
    cancelled: "Cancelled",
  },
} as const satisfies Record<Locale, Record<ContractStatus, string>>;

const STATUS_ACTION = {
  pl: {
    draft: "Przywróć szkic",
    active: "Aktywuj",
    completed: "Zakończ",
    cancelled: "Anuluj umowę",
  },
  en: {
    draft: "Revert to draft",
    active: "Activate",
    completed: "Complete",
    cancelled: "Cancel contract",
  },
} as const satisfies Record<Locale, Record<ContractStatus, string>>;

export const CONTRACT_TYPE_LABELS = TYPE.pl;
export const CONTRACT_CLIENT_ROLE_LABELS = ROLE.pl;
export const COMMISSION_TYPE_LABELS = COMMISSION.pl;
export const CONTRACT_STATUS_LABELS = STATUS.pl;
export const CONTRACT_STATUS_ACTIONS = STATUS_ACTION.pl;

export const CONTRACT_STATUS_ORDER: ContractStatus[] = [
  "draft",
  "active",
  "completed",
  "cancelled",
];

export function contractTypeLabels(locale: Locale = DEFAULT_LOCALE) {
  return copy(locale, TYPE);
}
export function contractRoleLabels(locale: Locale = DEFAULT_LOCALE) {
  return copy(locale, ROLE);
}
export function commissionTypeLabels(locale: Locale = DEFAULT_LOCALE) {
  return copy(locale, COMMISSION);
}
export function contractStatusLabels(locale: Locale = DEFAULT_LOCALE) {
  return copy(locale, STATUS);
}
export function contractStatusActions(locale: Locale = DEFAULT_LOCALE) {
  return copy(locale, STATUS_ACTION);
}

export function contractStatusTone(status: string): string {
  switch (status) {
    case "draft":
      return "bg-primary/8 text-foreground/70";
    case "active":
      return "bg-emerald-100 text-emerald-800";
    case "completed":
      return "bg-accent/30 text-primary";
    case "cancelled":
      return "bg-red-100 text-red-800";
    default:
      return "bg-primary/8 text-foreground/70";
  }
}

export function formatCommission(
  type: string,
  value: number | string | null | undefined,
  locale: Locale = DEFAULT_LOCALE,
): string {
  if (value == null || value === "") return "-";
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value);
  if (type === "percent") return `${n.toLocaleString(LOCALE_TAG[locale])} %`;
  return `${n.toLocaleString(LOCALE_TAG[locale], {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} PLN`;
}

export function formatContractDate(
  iso: string | null | undefined,
  locale: Locale = DEFAULT_LOCALE,
): string {
  if (!iso) return "-";
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [y, m, d] = iso.split("-");
    return locale === "en" ? `${d}/${m}/${y}` : `${d}.${m}.${y}`;
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(LOCALE_TAG[locale]);
}
