/**
 * Menu użytkownika i dzwonek powiadomień w nagłówku CRM.
 */
"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useCurrentUser } from "@/components/crm/auth/AuthProvider";
import { NotificationsDropdown } from "@/components/crm/shell/NotificationsDropdown";
import { ProfileDialog } from "@/components/crm/settings/ProfileDialog";
import {
  Bell,
  ChevronDown,
  LogOut,
  User as UserIcon,
} from "@/components/crm/icons";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { useLocale } from "@/lib/i18n";

export function NotificationsBell() {
  return <NotificationsDropdown />;
}

export function UserMenu() {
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
