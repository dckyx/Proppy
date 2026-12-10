"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Menu, X } from "lucide-react";
import { Collapse } from "@/components/ui/Collapse";
import { useLocale } from "@/lib/i18n";
import type { AgencyPublicProfile } from "@/types";

type PublicHeaderProps = {
  agency: AgencyPublicProfile;
};

export function PublicHeader({ agency }: PublicHeaderProps) {
  const { t } = useLocale();
  const pathname = usePathname() ?? "/";
  const logo = agency.theme_settings.logo_url;
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  // delikatny cień nagłówka dopiero po przewinięciu strony
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // adres w przeglądarce bywa poprzedzony prefiksem /site (przepisanie hosta)
  const path = pathname.replace(/^\/site(?=\/|$)/, "") || "/";
  const isActive = (href: string) =>
    path === href || path.startsWith(`${href}/`);

  const links = [
    { href: "/oferty", label: t("public.nav.offers") },
    { href: "/o-nas", label: t("public.nav.about") },
    { href: "/zespol", label: t("public.nav.team") },
  ] as const;
  const contact = { href: "/kontakt", label: t("public.nav.contact") };

  return (
    <header className="site-header sticky top-0 z-40 px-3 pt-3 sm:px-4">
      <div
        className={[
          "site-header-bar mx-auto max-w-6xl rounded-2xl border bg-background/80 backdrop-blur-xl transition-[box-shadow,border-color,background-color] duration-300",
          scrolled
            ? "border-primary/15 bg-background/90 shadow-[0_10px_30px_-14px_rgba(0,0,0,0.3)]"
            : "border-primary/10 shadow-[0_2px_10px_-6px_rgba(0,0,0,0.12)]",
        ].join(" ")}
      >
        <div className="flex h-14 items-center justify-between gap-3 pl-3 pr-2 sm:pl-4">
          <Link
            href="/"
            aria-label={`${agency.name}, ${t("public.nav.homeAria")}`}
            className="group flex min-w-0 items-center gap-2.5"
          >
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logo}
                alt={agency.name}
                className="h-9 w-auto max-w-[200px] object-contain"
              />
            ) : (
              <>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary font-heading text-base font-semibold text-background shadow-sm transition-transform group-hover:scale-105">
                  {agency.name.charAt(0)}
                </span>
                <span className="truncate font-heading text-base font-semibold tracking-tight text-primary sm:text-lg">
                  {agency.name}
                </span>
              </>
            )}
          </Link>

          <nav
            className="site-nav hidden items-center gap-0.5 rounded-full bg-primary/[0.05] p-1 md:flex"
            aria-label={t("public.nav.mainNav")}
          >
            {links.map((link) => {
              const active = isActive(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={[
                    "site-nav-link relative rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
                    active
                      ? "text-primary"
                      : "text-foreground/60 hover:text-primary",
                  ].join(" ")}
                >
                  {active ? (
                    <motion.span
                      layoutId="public-nav-pill"
                      aria-hidden
                      className="site-nav-pill absolute inset-0 rounded-full bg-background shadow-sm ring-1 ring-primary/10"
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 34,
                      }}
                    />
                  ) : null}
                  <span className="relative">{link.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href={contact.href}
              className="site-btn site-btn-pill hidden items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-background shadow-sm transition hover:bg-secondary hover:shadow md:inline-flex"
            >
              {contact.label}
              <ArrowRight size={14} aria-hidden />
            </Link>
            <button
              type="button"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full text-primary transition hover:bg-primary/8 md:hidden"
              aria-label={menuOpen ? t("common.close") : t("common.menu")}
              aria-expanded={menuOpen}
              aria-controls="public-mobile-nav"
              onClick={() => setMenuOpen((v) => !v)}
            >
              {menuOpen ? (
                <X size={18} aria-hidden />
              ) : (
                <Menu size={18} aria-hidden />
              )}
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {menuOpen ? (
            <Collapse key="mobile-nav" className="md:hidden">
              <nav
                id="public-mobile-nav"
                aria-label={t("public.nav.mobileNav")}
                className="border-t border-primary/10 p-2"
              >
                <ul className="flex flex-col gap-1">
                  {[...links, contact].map((link) => {
                    const active = isActive(link.href);
                    const isContact = link.href === contact.href;
                    return (
                      <li key={link.href}>
                        <Link
                          href={link.href}
                          onClick={() => setMenuOpen(false)}
                          aria-current={active ? "page" : undefined}
                          className={[
                            "flex items-center justify-between rounded-xl px-4 py-3 text-sm font-medium transition-colors",
                            isContact
                              ? "bg-primary text-background"
                              : active
                                ? "bg-primary/8 text-primary"
                                : "text-foreground/80 hover:bg-primary/5 hover:text-primary",
                          ].join(" ")}
                        >
                          {link.label}
                          <ArrowRight
                            size={14}
                            aria-hidden
                            className="opacity-50"
                          />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </nav>
            </Collapse>
          ) : null}
        </AnimatePresence>
      </div>
    </header>
  );
}
