/**
 * Linki menu bocznego CRM (pełne i same ikony) oraz dymek z etykietą.
 */
"use client";

import Link from "next/link";
import { createElement } from "react";
import { createPortal } from "react-dom";
import { portalRoot } from "@/lib/platform/portal-root";
import { AnimatePresence, motion } from "motion/react";
import { type LucideIcon } from "@/components/crm/icons";
import { FlyoutPos, navIcon, useFlyout } from "./nav-state";

export function FlyoutPortal({
  label,
  pos,
}: {
  label: string;
  pos: FlyoutPos | null;
}) {
  if (!pos || typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {pos ? (
        <motion.span
          key={label}
          role="tooltip"
          initial={{ opacity: 0, x: -6, scale: 0.96 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={{ opacity: 0, x: -4, scale: 0.96 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          style={{ top: pos.top, left: pos.left }}
          className="pointer-events-none fixed z-[100] -translate-y-1/2 whitespace-nowrap rounded-agency bg-primary px-2.5 py-1.5 text-xs font-medium text-background shadow-lg"
        >
          {label}
        </motion.span>
      ) : null}
    </AnimatePresence>,
    portalRoot(),
  );
}

export function NavLink({
  href,
  label,
  active,
  index,
  collapsed,
}: {
  href: string;
  label: string;
  active: boolean;
  index: number;
  collapsed: boolean;
}) {
  const flyout = useFlyout(collapsed);

  return (
    <motion.div
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{
        delay: 0.03 * index,
        duration: 0.3,
        ease: [0.22, 1, 0.36, 1],
      }}
    >
      <Link
        href={href}
        aria-label={label}
        onMouseEnter={flyout.onEnter}
        onMouseLeave={flyout.onLeave}
        onFocus={flyout.onEnter}
        onBlur={flyout.onLeave}
        className={[
          "relative flex items-center rounded-agency text-sm font-medium transition-colors",
          collapsed ? "justify-center px-2 py-2.5" : "gap-2.5 px-3 py-2",
          active ? "text-background" : "text-foreground/65 hover:text-primary",
        ].join(" ")}
      >
        {active ? (
          <motion.span
            layoutId="crm-nav-active"
            className="absolute inset-0 rounded-agency bg-primary shadow-sm"
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
          />
        ) : null}
        {createElement(navIcon(href), {
          size: 16,
          strokeWidth: 1.75,
          "aria-hidden": true,
          className: "relative z-10 shrink-0 opacity-90",
        })}
        <AnimatePresence initial={false}>
          {!collapsed ? (
            <motion.span
              key="label"
              initial={{ opacity: 0, width: 0 }}
              animate={{ opacity: 1, width: "auto" }}
              exit={{ opacity: 0, width: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 overflow-hidden whitespace-nowrap"
            >
              {label}
            </motion.span>
          ) : null}
        </AnimatePresence>
      </Link>
      {collapsed ? <FlyoutPortal label={label} pos={flyout.pos} /> : null}
    </motion.div>
  );
}

export function IconNavLink({
  href,
  label,
  active,
  collapsed,
  icon,
}: {
  href: string;
  label: string;
  active: boolean;
  collapsed: boolean;
  icon: LucideIcon;
}) {
  const Icon = icon;
  const flyout = useFlyout(collapsed);

  return (
    <div>
      <Link
        href={href}
        aria-label={label}
        onMouseEnter={flyout.onEnter}
        onMouseLeave={flyout.onLeave}
        className={[
          "flex items-center rounded-agency text-sm font-medium transition-colors",
          collapsed ? "justify-center px-2 py-2.5" : "gap-2.5 px-3 py-2",
          active
            ? "bg-primary/10 text-primary"
            : "text-foreground/65 hover:text-primary",
        ].join(" ")}
      >
        <Icon size={15} strokeWidth={1.75} aria-hidden />
        {!collapsed ? <span className="truncate">{label}</span> : null}
      </Link>
      {collapsed ? <FlyoutPortal label={label} pos={flyout.pos} /> : null}
    </div>
  );
}
