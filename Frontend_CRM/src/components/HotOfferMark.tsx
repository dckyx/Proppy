"use client";

/**
 * Oznaczenie popularnej oferty: ikona ognia + opcjonalna obramówka.
 */
import { Flame } from "@/components/crm/icons";

export function hotOfferFrameClass(isHot?: boolean | null) {
  if (!isHot) return "";
  return "border-orange-500/45 ring-1 ring-orange-500/30";
}

export function HotOfferIcon({
  className = "",
  title,
}: {
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={"hot"}
      aria-label={"hot"}
      className={[
        "inline-flex items-center justify-center text-orange-600",
        className,
      ].join(" ")}
    >
      <Flame size={14} strokeWidth={2} aria-hidden />
    </span>
  );
}

/** Badge w rogu miniatury / karty. */
export function HotOfferBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={[
        "inline-flex items-center gap-1 rounded border border-orange-500/40 bg-background/95 px-1.5 py-0.5 text-[10px] font-medium text-orange-700",
        className,
      ].join(" ")}
    >
      <Flame size={14} strokeWidth={2} aria-hidden />
    </span>
  );
}
