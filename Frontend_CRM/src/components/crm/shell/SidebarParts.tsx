/**
 * Elementy stopki i nagłówków sekcji menu bocznego.
 */
"use client";

import Link from "next/link";
import { type ReactNode } from "react";
import { Home } from "@/components/crm/icons";
import { FlyoutPortal } from "./NavLinks";
import { useFlyout } from "./nav-state";

export function SidebarSectionLabel({
  collapsed,
  children,
}: {
  collapsed: boolean;
  children: ReactNode;
}) {
  if (collapsed) {
    return <div className="mx-auto my-2 h-px w-6 bg-primary/10" aria-hidden />;
  }
  return (
    <p className="flex items-center gap-1.5 px-3 pb-1 text-[10px] font-medium uppercase tracking-wider text-foreground/40">
      {children}
    </p>
  );
}

export function SidebarFooter({
  collapsed,
  label,
}: {
  collapsed: boolean;
  label: string;
}) {
  const flyout = useFlyout(collapsed);
  return (
    <div
      className={[
        "border-t border-primary/10",
        collapsed ? "p-1.5" : "p-3",
      ].join(" ")}
    >
      <Link
        href="/"
        aria-label={label}
        onMouseEnter={flyout.onEnter}
        onMouseLeave={flyout.onLeave}
        onFocus={flyout.onEnter}
        onBlur={flyout.onLeave}
        className={[
          "flex items-center rounded-agency text-sm text-foreground/55 transition-colors hover:bg-primary/5 hover:text-primary",
          collapsed ? "justify-center px-2 py-2.5" : "gap-2 px-3 py-2",
        ].join(" ")}
      >
        <Home size={15} strokeWidth={1.75} aria-hidden />
        {!collapsed ? <span>{label}</span> : null}
      </Link>
      {collapsed ? <FlyoutPortal label={label} pos={flyout.pos} /> : null}
    </div>
  );
}
