/**
 * Budowa metadanych Next.js (SEO) dla strony biura i pojedynczej oferty.
 *
 * Źródło: profil agencji z API (seo_metadata, theme) oraz dane oferty.
 */
import type { Metadata } from "next";
import type { AgencyPublicProfile, PropertyPublic } from "@/types";

/** Kanoniczny URL strony (http na localhost, https w produkcji). */
function pageUrl(host: string, path = "/") {
  const local =
    host.includes("localhost") ||
    host.startsWith("127.") ||
    host.endsWith(".localhost");
  return `${local ? "http" : "https"}://${host}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Metadane strony biura (Open Graph, canonical, favicon z motywu). */
export function agencyMeta(opts: {
  agency: AgencyPublicProfile;
  host: string;
  title?: string;
  description?: string;
  path?: string;
}): Metadata {
  const { agency, host, path = "/" } = opts;
  const seo = agency.seo_metadata ?? {};
  const title = opts.title
    ? `${opts.title} · ${seo.title || agency.name}`
    : seo.title || agency.name;
  const description =
    opts.description ||
    seo.description ||
    `${agency.name}: oferty nieruchomości.`;
  // Z własną domeną canonical i og:url zawsze wskazują ją, nie adres platformy.
  const url = pageUrl(agency.canonical_host || host, path);
  const image = seo.og_image_url || undefined;

  return {
    title,
    description,
    keywords: seo.keywords,
    robots: seo.robots ?? "index,follow",
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      locale: "pl_PL",
      url,
      siteName: agency.name,
      title,
      description,
      ...(image ? { images: [{ url: image }] } : {}),
    },
    icons: agency.theme_settings?.favicon_url
      ? { icon: agency.theme_settings.favicon_url }
      : undefined,
  };
}

/** Metadane karty pojedynczej oferty (tytuł, opis, zdjęcie z galerii). */
export function propertyMeta(opts: {
  agency: AgencyPublicProfile;
  host: string;
  property: PropertyPublic;
}): Metadata {
  const { agency, host, property } = opts;
  const price = new Intl.NumberFormat("pl-PL", {
    style: "currency",
    currency: property.currency,
    maximumFractionDigits: 0,
  }).format(property.price);

  const meta = agencyMeta({
    agency,
    host,
    title: property.title,
    description: [
      property.description.slice(0, 140),
      property.location?.city,
      price,
    ]
      .filter(Boolean)
      .join(" · "),
    path: `/oferty/${property.slug}`,
  });

  const image =
    property.gallery?.find((g) => g.is_main)?.url ??
    property.gallery?.[0]?.url ??
    agency.seo_metadata?.og_image_url;

  return {
    ...meta,
    openGraph: {
      ...meta.openGraph,
      type: "article",
      ...(image ? { images: [{ url: image, alt: property.title }] } : {}),
    },
  };
}

/** Metadane warstwy marketingowej produktu (domena SaaS, nie tenant). */
export function saasMeta(title = "EstateCRM"): Metadata {
  return {
    title,
    description: "CRM i strona ofertowa dla polskich biur nieruchomości.",
    // Ikona karty zależna od motywu przeglądarki.
    icons: {
      icon: [
        {
          url: "/brand/proppy-mark-light.svg",
          type: "image/svg+xml",
          media: "(prefers-color-scheme: light)",
        },
        {
          url: "/brand/proppy-mark-dark.svg",
          type: "image/svg+xml",
          media: "(prefers-color-scheme: dark)",
        },
      ],
    },
  };
}
