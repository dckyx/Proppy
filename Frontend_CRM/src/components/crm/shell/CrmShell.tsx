/**
 * Szablon układu panelu CRM (sidebar, nagłówek, nawigacja).
 */
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  AnimatePresence,
  LayoutGroup,
  MotionConfig,
  motion,
} from "motion/react";
import { RequireAdmin } from "@/components/crm/auth/RequireRole";
import { useCurrentUser } from "@/components/crm/auth/AuthProvider";
import { CrmThemePicker } from "@/components/crm/settings/CrmThemePicker";
import {
  ChevronLeft,
  ChevronRight,
  Menu,
  Settings2,
  X,
} from "@/components/crm/icons";
import { useLocale } from "@/lib/i18n";
import type { AgencyPublicProfile } from "@/types";
import { IconNavLink, NavLink } from "./NavLinks";
import { SidebarFooter, SidebarSectionLabel } from "./SidebarParts";
import { NotificationsBell, UserMenu } from "./UserMenu";
import {
  ADMIN_NAV,
  NAV_ITEMS,
  useIsDesktop,
  useNavCollapsed,
} from "./nav-state";

type CrmShellProps = {
  agency: AgencyPublicProfile | null;
  children: React.ReactNode;
};

export function CrmShell({ agency, children }: CrmShellProps) {
  const pathname = usePathname();
  const { t } = useLocale();
  const { hasRole } = useCurrentUser();
  const { collapsed: savedCollapsed, toggle } = useNavCollapsed();
  const isDesktop = useIsDesktop();
  // Szuflada zapamiętuje, na której stronie została otwarta — po przejściu
  // na inną stronę jest więc automatycznie zamknięta (bez efektu z setState).
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const drawerOpen = drawerPath === pathname;
  const setDrawerOpen = (open: boolean) =>
    setDrawerPath(open ? pathname : null);
  const name = agency?.name ?? t("crm.agencyFallback");

  // W szufladzie na telefonie menu zawsze pokazuje pełne etykiety.
  const collapsed = savedCollapsed && isDesktop;

  // Escape zamyka szufladę; w tle blokujemy przewijanie strony.
  useEffect(() => {
    if (!drawerOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setDrawerPath(null);
    }
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [drawerOpen]);

  const visibleNav = NAV_ITEMS.filter((item) => {
    if (!("roles" in item) || !item.roles) return true;
    return hasRole([...item.roles]);
  }).map((item) => ({ ...item, label: t(item.labelKey) }));

  const adminItems = ADMIN_NAV.map((item) => ({
    ...item,
    label: t(item.labelKey),
  }));

  const pageTitle =
    visibleNav.find(
      (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
    )?.label ??
    adminItems.find(
      (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
    )?.label ??
    "CRM";

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-full flex-1 bg-[color-mix(in_oklab,var(--agency-muted)_55%,transparent)]">
        <AnimatePresence>
          {drawerOpen && !isDesktop ? (
            <motion.button
              type="button"
              aria-label={t("crm.nav.collapse")}
              onClick={() => setDrawerOpen(false)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 z-40 bg-black/40 md:hidden"
            />
          ) : null}
        </AnimatePresence>

        <aside
          className={[
            "flex flex-col border-r border-primary/10 bg-background",
            "transition-[width,transform] duration-300 ease-out",
            // telefon: szuflada wysuwana z lewej
            "fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw]",
            drawerOpen ? "translate-x-0 shadow-xl" : "-translate-x-full",
            // desktop: stały panel, który zwija się do ikon
            "md:sticky md:top-0 md:z-30 md:h-dvh md:shrink-0 md:translate-x-0 md:shadow-none",
            savedCollapsed ? "md:w-14" : "md:w-60",
          ].join(" ")}
        >
          <div
            className={[
              "flex border-b border-primary/10",
              collapsed
                ? "flex-col items-center gap-2 px-1.5 py-3"
                : "items-start justify-between gap-2 px-3 py-4",
            ].join(" ")}
          >
            <div
              className={collapsed ? "min-w-0 text-center" : "min-w-0 flex-1"}
            >
              {!collapsed ? (
                <p className="text-xs font-medium tracking-wide text-foreground/45">
                  CRM
                </p>
              ) : null}
              <Link
                href="/crm/dashboard"
                aria-label={t("crm.nav.dashboardAria")}
                title={collapsed ? name : undefined}
                className={[
                  "block font-heading font-semibold text-primary transition-opacity hover:opacity-70",
                  collapsed
                    ? "truncate text-center text-xs"
                    : "mt-1 truncate text-base",
                ].join(" ")}
              >
                {collapsed ? name.slice(0, 1).toUpperCase() : name}
              </Link>
            </div>
            {isDesktop ? (
              <button
                type="button"
                onClick={toggle}
                aria-pressed={collapsed}
                aria-label={
                  collapsed ? t("crm.nav.expand") : t("crm.nav.collapse")
                }
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-agency border border-primary/12 text-foreground/55 transition hover:bg-primary/5 hover:text-primary"
              >
                {collapsed ? (
                  <ChevronRight size={16} strokeWidth={1.75} aria-hidden />
                ) : (
                  <ChevronLeft size={16} strokeWidth={1.75} aria-hidden />
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label={t("crm.nav.collapse")}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-agency border border-primary/12 text-foreground/55 transition hover:bg-primary/5 hover:text-primary"
              >
                <X size={18} strokeWidth={1.75} aria-hidden />
              </button>
            )}
          </div>

          <LayoutGroup>
            <nav
              className={[
                "flex flex-1 flex-col gap-0.5 overflow-y-auto py-2",
                collapsed ? "px-1.5" : "px-3",
              ].join(" ")}
              aria-label={t("crm.nav.aria")}
            >
              {visibleNav.map((item, index) => {
                const active =
                  pathname === item.href ||
                  pathname.startsWith(`${item.href}/`);
                return (
                  <NavLink
                    key={item.href}
                    href={item.href}
                    label={item.label}
                    active={active}
                    index={index}
                    collapsed={collapsed}
                  />
                );
              })}

              <RequireAdmin>
                <div
                  className={
                    collapsed ? "mt-2" : "mt-3 border-t border-primary/8 pt-3"
                  }
                >
                  <SidebarSectionLabel collapsed={collapsed}>
                    <Settings2 size={12} strokeWidth={1.75} aria-hidden />
                    {t("crm.nav.admin")}
                  </SidebarSectionLabel>
                  <div className="flex flex-col gap-0.5">
                    {adminItems.map((item) => {
                      const active =
                        pathname === item.href ||
                        pathname.startsWith(`${item.href}/`);
                      return (
                        <IconNavLink
                          key={item.href}
                          href={item.href}
                          label={item.label}
                          active={active}
                          collapsed={collapsed}
                          icon={item.icon}
                        />
                      );
                    })}
                  </div>
                </div>
              </RequireAdmin>
            </nav>
          </LayoutGroup>

          <SidebarFooter
            collapsed={collapsed}
            label={t("crm.nav.publicSite")}
          />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 border-b border-primary/10 bg-background/90 backdrop-blur-md">
            <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  aria-label={t("crm.nav.expand")}
                  aria-expanded={drawerOpen}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-agency border border-primary/12 text-foreground/70 transition hover:bg-primary/5 hover:text-primary md:hidden"
                >
                  <Menu size={18} strokeWidth={1.75} aria-hidden />
                </button>
                <div className="min-w-0">
                  <p className="text-xs text-foreground/45">{name}</p>
                  <p className="truncate text-sm font-medium text-foreground/80">
                    {pageTitle}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <CrmThemePicker />
                <NotificationsBell />
                <UserMenu />
              </div>
            </div>
          </header>

          <main className="mx-auto w-full max-w-[90rem] flex-1 px-4 py-6 sm:px-6 sm:py-8">
            {/* Tylko wejście: bez czekania na animację wyjścia nawigacja nie zwalnia. */}
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            >
              {children}
            </motion.div>
          </main>
        </div>
      </div>
    </MotionConfig>
  );
}
