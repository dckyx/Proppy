"use client";

import Link from "next/link";
import { ProppyLogo } from "@/components/brand/ProppyLogo";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { copy, useLocale } from "@/lib/i18n";

export function SaasFooter() {
  const { t, locale } = useLocale();
  const legal = copy(locale, {
    pl: { label: "Informacje prawne", cookies: "Polityka cookies", privacy: "Polityka prywatności" },
    en: { label: "Legal", cookies: "Cookie policy", privacy: "Privacy policy" },
  });

  const footerLinks = [
    { href: "/", label: t("saas.nav.product") },
    { href: "/funkcje", label: t("saas.nav.features") },
    { href: "/kontakt", label: t("saas.nav.contact") },
  ] as const;

  return (
    <footer className="border-t border-stone-200/80 px-4 py-10 dark:border-stone-800">
      <div className="mx-auto flex max-w-5xl flex-col gap-6">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-3">
            <ProppyLogo className="h-6" />
            <p className="text-sm text-stone-500">{t("saas.tagline")}</p>
          </div>
          <nav className="flex flex-wrap gap-x-5 gap-y-2">
            {footerLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="text-sm text-stone-500 transition hover:text-[#1e3a5f] dark:hover:text-[#9ec5e8]"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex justify-end border-t border-stone-200/80 pt-5 dark:border-stone-800">
          <LanguageSwitcher variant="light" />
        </div>
        <div className="flex flex-col items-center justify-between gap-3 text-xs text-stone-500 sm:flex-row">
          <p>© 2026 Proppy CRM</p>
          <nav aria-label={legal.label} className="flex flex-wrap gap-x-5 gap-y-1">
            <Link href="/polityka-cookies" className="transition hover:text-[#1e3a5f] dark:hover:text-[#9ec5e8]">
              {legal.cookies}
            </Link>
            <Link href="/polityka-prywatnosci" className="transition hover:text-[#1e3a5f] dark:hover:text-[#9ec5e8]">
              {legal.privacy}
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
