/**
 * Szablon layoutu panelu CRM (sidebar, nagłówek, nawigacja).
 *
 * Desktop (od 768 px): menu stałe, zwijane do ikon; po najechaniu na ikonę
 * pojawia się etykieta. Telefon: menu ukryte, otwierane przyciskiem w nagłówku
 * jako szuflada z tłem przyciemniającym stronę.
 *
 * Ikony: Lucide (`@/components/crm/icons`).
 */
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createElement,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { portalRoot } from "@/lib/portal-root";
import {
  AnimatePresence,
  LayoutGroup,
  MotionConfig,
  motion,
} from "motion/react";
import { RequireAdmin } from "@/components/crm/auth/RequireRole";
import { useCurrentUser } from "@/components/crm/auth/AuthProvider";
import { CrmThemePicker } from "@/components/crm/CrmThemePicker";
import { NotificationsDropdown } from "@/components/crm/NotificationsDropdown";
import { ProfileDialog } from "@/components/crm/ProfileDialog";
import {
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  CRM_NAV_ICONS,
  Home,
  LayoutTemplate,
  LogOut,
  Menu,
  Settings2,
  User as UserIcon,
  X,
  type LucideIcon,
} from "@/components/crm/icons";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { useLocale } from "@/lib/i18n";
import type { AgencyPublicProfile } from "@/types";

const NAV_COLLAPSE_KEY = "crm-nav-collapsed";

const NAV_ITEMS = [
  { href: "/crm/dashboard", labelKey: "crm.nav.dashboard" },
  { href: "/crm/properties", labelKey: "crm.nav.properties" },
  { href: "/crm/clients", labelKey: "crm.nav.clients" },
  { href: "/crm/leads", labelKey: "crm.nav.leads" },
  { href: "/crm/matches", labelKey: "crm.nav.matches" },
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

const ADMIN_NAV = [
  { href: "/crm/site", labelKey: "crm.nav.site", icon: LayoutTemplate },
  { href: "/crm/settings", labelKey: "crm.nav.settings", icon: Settings2 },
  { href: "/crm/audit", labelKey: "crm.nav.audit", icon: ClipboardList },
] as const;

type CrmShellProps = {
  agency: AgencyPublicProfile | null;
  children: React.ReactNode;
};

function navIcon(href: string): LucideIcon {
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

/** Czy menu jest zwinięte do ikon — zapamiętane w przeglądarce. */
function useNavCollapsed() {
  const collapsed = useSyncExternalStore(
    subscribeNav,
    readNavCollapsed,
    () => false,
  );

  function toggle() {
    try {
      localStorage.setItem(NAV_COLLAPSE_KEY, collapsed ? "0" : "1");
    } catch {
      /* tryb prywatny — stan nie zostanie zapamiętany */
    }
    navListeners.forEach((notify) => notify());
  }

  return { collapsed, toggle };
}

const DESKTOP_QUERY = "(min-width: 768px)";

/** Czy ekran jest szerszy niż 768 px (od tego miejsca menu jest stałe). */
function useIsDesktop(): boolean {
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

/** Czy pokazywać etykietę przy hover (nie na telefonach / touch). */
function canShowFlyout(): boolean {
  if (typeof window === "undefined") return false;
  if (window.innerWidth < 768) return false;
  return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

type FlyoutPos = { top: number; left: number };

function useFlyout(collapsed: boolean) {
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

function FlyoutPortal({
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

function NavLink({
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

function IconNavLink({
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

function NotificationsBell() {
  return <NotificationsDropdown />;
}

function UserMenu() {
  const { t } = useLocale();
  const { user, loading, displayName, isAdmin, logout } = useCurrentUser();
  const [open, setOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointer(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (loading) {
    return (
      <div className="h-9 w-28 animate-pulse rounded-agency bg-primary/10" />
    );
  }

  if (!user) return null;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2 rounded-agency border border-primary/12 py-1 pl-1 pr-2.5 transition hover:bg-primary/5"
      >
        {user.photo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={user.photo_url}
            alt=""
            className="h-7 w-7 rounded-full object-cover ring-1 ring-primary/15"
          />
        ) : (
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
            {displayName.slice(0, 1).toUpperCase()}
          </span>
        )}
        <span className="hidden max-w-[9rem] truncate text-left text-sm text-foreground/80 sm:block">
          {displayName}
        </span>
        <ChevronDown
          size={14}
          strokeWidth={1.75}
          aria-hidden
          className={[
            "text-foreground/40 transition",
            open ? "rotate-180" : "",
          ].join(" ")}
        />
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="absolute right-0 top-full z-40 mt-2 w-56 overflow-hidden rounded-agency border border-primary/10 bg-background shadow-lg"
          >
            <div className="border-b border-primary/8 px-3 py-3">
              <p className="truncate text-sm font-medium text-foreground">
                {displayName}
              </p>
              <p className="mt-0.5 truncate text-xs text-foreground/50">
                {user.email}
              </p>
              <p className="mt-1 text-[11px] font-medium uppercase tracking-wide text-foreground/40">
                {isAdmin ? t("crm.roles.admin") : t("crm.roles.agent")}
              </p>
            </div>
            <div className="p-1.5">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  setProfileOpen(true);
                }}
                className="flex w-full items-center gap-2 rounded-agency px-3 py-2 text-left text-sm text-foreground/70 transition hover:bg-primary/5 hover:text-primary"
              >
                <UserIcon size={15} strokeWidth={1.75} aria-hidden />
                Mój profil
              </button>
              <Link
                href="/crm/notifications"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2 rounded-agency px-3 py-2 text-sm text-foreground/70 transition hover:bg-primary/5 hover:text-primary"
              >
                <Bell size={15} strokeWidth={1.75} aria-hidden />
                {t("crm.nav.notifications")}
              </Link>
              <div className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="text-sm text-foreground/70">
                  {t("lang.label")}
                </span>
                <LanguageSwitcher variant="muted" />
              </div>
              <div className="my-1 h-px bg-primary/8" aria-hidden />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  void logout();
                }}
                className="flex w-full items-center gap-2 rounded-agency px-3 py-2 text-left text-sm text-red-700 transition hover:bg-red-500/8"
              >
                <LogOut size={15} strokeWidth={1.75} aria-hidden />
                {t("crm.logout")}
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
      {profileOpen ? (
        <ProfileDialog onClose={() => setProfileOpen(false)} />
      ) : null}
    </div>
  );
}

function SidebarSectionLabel({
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

function SidebarFooter({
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
