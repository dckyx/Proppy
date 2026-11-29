/**
 * Znacznik statusu oferty: kolor + ikona, żeby status było widać od razu.
 * `solid` — pełne tło (na zdjęciu karty), `soft` — jasne tło z obwódką (tabele, listy).
 */

import {
  Archive,
  BadgeCheck,
  Bookmark,
  CircleCheck,
  KeyRound,
  Pencil,
  type LucideIcon,
} from "@/components/crm/icons";
import { STATUS_LABELS } from "@/lib/crm/property-labels";
import type { PropertyStatus } from "@/types";

export const STATUS_STYLES: Record<
  string,
  { icon: LucideIcon; soft: string; solid: string; panel: string; tint: string; bar: string }
> = {
  draft: {
    icon: Pencil,
    soft: "bg-slate-100 text-slate-700 ring-slate-300",
    solid: "bg-slate-600 text-white",
    panel: "border-slate-400/40",
    tint: "bg-slate-500/[0.10]",
    bar: "border-l-slate-500",
  },
  active: {
    icon: CircleCheck,
    soft: "bg-emerald-100 text-emerald-800 ring-emerald-600/30",
    solid: "bg-emerald-600 text-white",
    panel: "border-emerald-500/30",
    tint: "bg-emerald-500/[0.08]",
    bar: "border-l-emerald-600",
  },
  reserved: {
    icon: Bookmark,
    soft: "bg-amber-100 text-amber-900 ring-amber-500/40",
    solid: "bg-amber-400 text-amber-950",
    panel: "border-amber-500/35",
    tint: "bg-amber-500/[0.09]",
    bar: "border-l-amber-500",
  },
  sold: {
    icon: BadgeCheck,
    soft: "bg-sky-100 text-sky-900 ring-sky-600/30",
    solid: "bg-sky-700 text-white",
    panel: "border-sky-500/30",
    tint: "bg-sky-500/[0.08]",
    bar: "border-l-sky-700",
  },
  rented: {
    icon: KeyRound,
    soft: "bg-violet-100 text-violet-900 ring-violet-600/30",
    solid: "bg-violet-600 text-white",
    panel: "border-violet-500/30",
    tint: "bg-violet-500/[0.08]",
    bar: "border-l-violet-600",
  },
  archived: {
    icon: Archive,
    soft: "bg-stone-100 text-stone-600 ring-stone-300",
    solid: "bg-stone-500 text-white",
    panel: "border-stone-400/40",
    tint: "bg-stone-500/[0.08]",
    bar: "border-l-stone-500",
  },
};

type Props = {
  status: string;
  variant?: "soft" | "solid";
  className?: string;
};

export function PropertyStatusBadge({
  status,
  variant = "soft",
  className,
}: Props) {
  const style = STATUS_STYLES[status] ?? STATUS_STYLES.draft;
  const Icon = style.icon;
  const label = STATUS_LABELS[status as PropertyStatus] ?? status;
  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold",
        variant === "solid"
          ? `${style.solid} shadow-md`
          : `${style.soft} ring-1 ring-inset`,
        className ?? "",
      ].join(" ")}
    >
      <Icon size={13} strokeWidth={2.25} aria-hidden className="shrink-0" />
      {label}
    </span>
  );
}
