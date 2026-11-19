import type { ReactNode } from "react";
import type { LucideIcon } from "@/components/crm/icons";

type MetaItemProps = {
  icon: LucideIcon;
  children: ReactNode;
  className?: string;
};

/** Drobna informacja z ikoną (e-mail, telefon, miasto…) pod głównym tytułem rekordu. */
export function MetaItem({
  icon: Icon,
  children,
  className = "",
}: MetaItemProps) {
  return (
    <span
      className={[
        "inline-flex min-w-0 items-center gap-1.5 text-xs text-foreground/55",
        className,
      ].join(" ")}
    >
      <Icon
        size={13}
        strokeWidth={1.75}
        aria-hidden
        className="shrink-0 text-foreground/35"
      />
      <span className="truncate">{children}</span>
    </span>
  );
}
