"use client";

import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import {
  SOCIAL_LABELS,
  SOCIAL_NETWORKS,
  SocialIcon,
} from "@/components/site/layout/SocialIcons";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { copy, useLocale } from "@/lib/i18n";
import { platformHomeUrl } from "@/lib/platform/platform";
import type { AgencyPublicProfile } from "@/types";

type PublicFooterProps = {
  agency: AgencyPublicProfile;
};

export function PublicFooter({ agency }: PublicFooterProps) {
  const { locale, t } = useLocale();
  const labels = copy(locale, {
    pl: {
      menu: "Menu",
      contact: "Kontakt",
      rights: "Wszelkie prawa zastrzeżone.",
      social: "Media społecznościowe",
      cookies: "Polityka cookies",
      favorites: "Ulubione",
      poweredBy: "Strona działa na",
    },
    en: {
      menu: "Menu",
      contact: "Contact",
      rights: "All rights reserved.",
      social: "Social media",
      cookies: "Cookie policy",
      favorites: "Favourites",
      poweredBy: "Powered by",
    },
  });

  const links = [
    { href: "/oferty", label: t("public.nav.offers") },
    { href: "/o-nas", label: t("public.nav.about") },
    { href: "/zespol", label: t("public.nav.team") },
    { href: "/ulubione", label: labels.favorites },
    { href: "/kontakt", label: t("public.nav.contact") },
    { href: "/prywatnosc", label: t("public.nav.privacy") },
    { href: "/cookies", label: labels.cookies },
  ] as const;

  const phone = agency.phone?.trim();
  const email = agency.email?.trim();
  const address = agency.address?.trim();
  const nip = agency.nip?.trim();
  const logo = agency.theme_settings.logo_url;
  const socials = SOCIAL_NETWORKS.flatMap((n) => {
    const url = agency.social_links?.[n]?.trim();
    return url && /^https?:\/\//i.test(url) ? [[n, url] as const] : [];
  });

  return (
    <footer className="mt-auto bg-primary text-background">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr]">
          <div className="space-y-4">
            <Link
              href="/"
              className="inline-flex items-center gap-3"
              aria-label={agency.name}
            >
              {logo ? (
                // Logo na jasnym podkładzie, żeby było czytelne na każdym kolorze stopki.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logo}
                  alt={agency.name}
                  className="h-11 w-auto max-w-[200px] rounded-lg bg-background/95 object-contain p-1.5"
                />
              ) : (
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-background/95 font-heading text-lg font-semibold text-primary">
                  {agency.name.charAt(0)}
                </span>
              )}
              <span className="font-heading text-xl font-semibold">
                {agency.name}
              </span>
            </Link>
            <p className="max-w-xs text-sm leading-relaxed text-background/70">
              {t("public.footer.tagline")}
            </p>
            {socials.length > 0 ? (
              <ul className="flex flex-wrap gap-2" aria-label={labels.social}>
                {socials.map(([network, url]) => (
                  <li key={network}>
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={SOCIAL_LABELS[network]}
                      title={SOCIAL_LABELS[network]}
                      className="flex h-9 w-9 items-center justify-center rounded-full border border-background/20 text-background/80 transition hover:border-accent hover:bg-accent hover:text-primary"
                    >
                      <SocialIcon network={network} size={16} />
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <nav aria-label={labels.menu}>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
              {labels.menu}
            </p>
            <ul className="mt-4 space-y-2 text-sm text-background/80">
              {links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="transition hover:text-accent"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
              {labels.contact}
            </p>
            <ul className="mt-4 space-y-2 text-sm text-background/80">
              {phone ? (
                <li>
                  <a
                    href={`tel:${phone.replace(/\s/g, "")}`}
                    className="inline-flex items-center gap-2 transition hover:text-accent"
                  >
                    <Phone size={14} strokeWidth={1.75} aria-hidden />
                    {phone}
                  </a>
                </li>
              ) : null}
              {email ? (
                <li>
                  <a
                    href={`mailto:${email}`}
                    className="inline-flex items-center gap-2 break-all transition hover:text-accent"
                  >
                    <Mail size={14} strokeWidth={1.75} aria-hidden />
                    {email}
                  </a>
                </li>
              ) : null}
              {address ? (
                <li className="flex items-start gap-2">
                  <MapPin
                    size={14}
                    strokeWidth={1.75}
                    aria-hidden
                    className="mt-0.5 shrink-0"
                  />
                  <span>{address}</span>
                </li>
              ) : null}
              {nip ? <li className="text-background/65">NIP: {nip}</li> : null}
            </ul>
          </div>
        </div>

        <div className="mt-10 grid items-center gap-4 border-t border-background/15 pt-5 text-xs text-background/60 sm:grid-cols-3">
          <div className="flex justify-center sm:justify-start">
            <LanguageSwitcher variant="dark" />
          </div>
          <p className="text-center">
            © 2026 {agency.name}. {labels.rights}{" "}
            <span className="whitespace-nowrap">
              {labels.poweredBy}{" "}
              <a
                href={platformHomeUrl()}
                target="_blank"
                rel="noopener"
                className="font-medium text-background/85 underline-offset-2 transition hover:text-accent hover:underline"
              >
                Proppy CRM
              </a>
            </span>
          </p>
          <div className="flex justify-center sm:justify-end">
            <Link
              href="/crm/login"
              className="transition hover:text-background/90"
            >
              {t("public.nav.crm")}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
