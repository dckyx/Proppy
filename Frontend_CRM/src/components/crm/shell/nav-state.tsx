/** Stan menu bocznego CRM: pozycje, zwijanie, wykrywanie komputera i dymki po najechaniu */
"use client";

import { useState, useSyncExternalStore } from "react";
import {
  ClipboardList,
  CRM_NAV_ICONS,
  LayoutTemplate,
  Settings2,
  type LucideIcon,
} from "@/components/crm/icons";

const NAV_COLLAPSE_KEY = "crm-nav-collapsed";

export const NAV_ITEMS = [
  { href: "/crm/dashboard", labelKey: "crm.nav.dashboard" },
  { href: "/crm/properties", labelKey: "crm.nav.properties" },
  { href: "/crm/clients", labelKey: "crm.nav.clients" },
  { href: "/crm/leads", labelKey: "crm.nav.leads" },
  { href: "/crm/matches", labelKey: "crm.nav.matches" },
  { href: "/crm/market", labelKey: "crm.nav.market" },
  { href: "/crm/calendar", labelKey: "crm.nav.calendar" },
  { href: "/crm/tasks", labelKey: "crm.nav.tasks" },
  {
    href: "/crm/contracts",
    labelKey: "crm.nav.contracts",
    roles: ["admin"] as const,
  },
  { href: "/crm/team", labelKey: "crm.nav.team" },
  { href: "/crm/notifications", labelKey: "crm.nav.notifications" },
] as const;

export const ADMIN_NAV = [
  { href: "/crm/site", labelKey: "crm.nav.site", icon: LayoutTemplate },
  { href: "/crm/settings", labelKey: "crm.nav.settings", icon: Settings2 },
  { href: "/crm/audit", labelKey: "crm.nav.audit", icon: ClipboardList },
] as const;

export function navIcon(href: string): LucideIcon {
  return CRM_NAV_ICONS[href as keyof typeof CRM_NAV_ICONS] ?? Settings2;
}

const navListeners = new Set<() => void>();

function subscribeNav(callback: () => void) {
  navListeners.add(callback);
  return () => navListeners.delete(callback);
}

function readNavCollapsed(): boolean {
  try {
    return localStorage.getItem(NAV_COLLAPSE_KEY) === "1";
  } catch {
    return false;
  }
}

/** Czy menu jest zwinięte do ikon (zapamiętane w przeglądarce) */
export function useNavCollapsed() {
  const collapsed = useSyncExternalStore(
    subscribeNav,
    readNavCollapsed,
    () => false,
  );

  function toggle() {
    try {
      localStorage.setItem(NAV_COLLAPSE_KEY, collapsed ? "0" : "1");
    } catch {
      /* tryb prywatny, więc stan nie zostanie zapamiętany */
    }
    navListeners.forEach((notify) => notify());
  }

  return { collapsed, toggle };
}

const DESKTOP_QUERY = "(min-width: 768px)";

/** Czy ekran jest szerszy niż 768 px (od tego miejsca menu jest stałe) */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(DESKTOP_QUERY);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => true,
  );
}

/** Czy pokazywać podpis po najechaniu (nie na telefonach i ekranach dotykowych) */
function canShowFlyout(): boolean {
  if (typeof window === "undefined") return false;
  if (window.innerWidth < 768) return false;
  return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

export type FlyoutPos = { top: number; left: number };

export function useFlyout(collapsed: boolean) {
  const [pos, setPos] = useState<FlyoutPos | null>(null);

  function show(el: HTMLElement) {
    if (!collapsed || !canShowFlyout()) return;
    const r = el.getBoundingClientRect();
    setPos({ top: r.top + r.height / 2, left: r.right + 10 });
  }

  function onEnter(
    e: React.MouseEvent<HTMLElement> | React.FocusEvent<HTMLElement>,
  ) {
    show(e.currentTarget);
  }

  function onLeave() {
    setPos(null);
  }

  return { pos, onEnter, onLeave };
}
