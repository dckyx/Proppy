"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Menu, X } from "lucide-react";
import { useState } from "react";
import { ProppyLogo } from "@/components/brand/ProppyLogo";
import { ThemeToggle } from "@/components/saas/ThemeToggle";
import { useLocale } from "@/lib/i18n";

/** Pływający pasek nawigacji (szkło + rozmycie), zajmuje 72 px w układzie. */
export function SaasHeader() {
  const { t } = useLocale();
  const pathname = usePathname();
  const [hover, setHover] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const links = [
    { href: "/", label: t("saas.nav.product") },
    { href: "/funkcje", label: t("saas.nav.features") },
    { href: "/kontakt", label: t("saas.nav.contact") },
  ] as const;

  return (
    <header className="pointer-events-none sticky top-0 z-50 h-[72px]">
      <motion.div
        initial={{ y: -40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-auto mx-auto mt-3 w-[calc(100%-1.5rem)] max-w-2xl"
      >
        <div className="flex h-12 items-center justify-between rounded-full border border-black/5 bg-white/65 pl-5 pr-2 shadow-[0_8px_30px_-12px_rgba(0,0,0,0.25)] backdrop-blur-xl dark:border-white/10 dark:bg-stone-900/60">
          <Link
            href="/"
            aria-label={t("saas.nav.homeAria")}
            className="flex items-center"
          >
            <ProppyLogo variant="mark" className="h-8" />
          </Link>

          <nav
            className="hidden items-center sm:flex"
            onMouseLeave={() => setHover(null)}
          >
            {links.map((link) => {
              const active =
                link.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onMouseEnter={() => setHover(link.href)}
                  className={`relative rounded-full px-4 py-1.5 text-sm transition-colors ${
                    active
                      ? "font-semibold text-[#1e3a5f] dark:text-[#9ec5e8]"
                      : "text-stone-600 dark:text-stone-400"
                  }`}
                >
                  {hover === link.href ? (
                    <motion.span
                      layoutId="nav-hover"
                      className="absolute inset-0 rounded-full bg-[#1e3a5f]/8 dark:bg-white/10"
                      transition={{
                        type: "spring",
                        stiffness: 380,
                        damping: 32,
                      }}
                    />
                  ) : null}
                  <span className="relative">{link.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-1">
            <ThemeToggle />
            <button
              type="button"
              aria-label="Menu"
              aria-expanded={open}
              onClick={() => setOpen((o) => !o)}
              className="flex h-9 w-9 items-center justify-center rounded-full text-stone-700 hover:bg-black/5 sm:hidden dark:text-stone-300 dark:hover:bg-white/10"
            >
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {open ? (
            <motion.nav
              initial={{ opacity: 0, y: -8, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.97 }}
              transition={{ duration: 0.2 }}
              className="mt-2 flex flex-col rounded-3xl border border-black/5 bg-white/85 p-2 shadow-xl backdrop-blur-xl sm:hidden dark:border-white/10 dark:bg-stone-900/85"
            >
              {links.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className="rounded-2xl px-4 py-3 text-base text-stone-800 hover:bg-black/5 dark:text-stone-100 dark:hover:bg-white/10"
                >
                  {link.label}
                </Link>
              ))}
            </motion.nav>
          ) : null}
        </AnimatePresence>
      </motion.div>
    </header>
  );
}
