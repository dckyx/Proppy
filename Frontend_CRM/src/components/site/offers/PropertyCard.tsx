"use client";

import Link from "next/link";
import {
  formatPrice,
  mainImage,
  propertyTypeLabel,
  transactionLabel,
} from "@/lib/site/property-ui";
import { FavoriteButton } from "@/components/site/offers/FavoriteButton";
import { Photo } from "@/components/ui/Photo";
import { useLocale } from "@/lib/i18n";
import type { PropertyListItem } from "@/types";

/**
 * Wariant karty — zależy od rozmiaru modułu ofert:
 *  - compact: wiersz listy (miniatura + dane),
 *  - card:    zwykła karta w siatce,
 *  - large:   duża karta z wyższym zdjęciem i krótkim opisem.
 */
export type PropertyCardVariant = "compact" | "card" | "large";

type PropertyCardProps = {
  item: PropertyListItem;
  priority?: boolean;
  variant?: PropertyCardVariant;
};

function metaLine(item: PropertyListItem, roomsLabel: (n: number) => string) {
  return [
    item.area ? `${item.area} m²` : null,
    item.rooms ? roomsLabel(item.rooms) : null,
    item.location?.city,
  ]
    .filter(Boolean)
    .join(" · ");
}

function Badges({
  typeLabel,
  txLabel,
}: {
  typeLabel: string;
  txLabel: string;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <span className="rounded-agency bg-background/95 px-2 py-0.5 text-[11px] font-medium text-primary">
        {txLabel}
      </span>
      <span className="rounded-agency bg-background/95 px-2 py-0.5 text-[11px] font-medium text-foreground/70">
        {typeLabel}
      </span>
    </div>
  );
}

/** Zdjęcie jako prawdziwy <img> (zamiast tła CSS): leniwe ładowanie i srcset. */
function CardImage({
  item,
  sizes,
  priority,
}: {
  item: PropertyListItem;
  sizes: string;
  priority?: boolean;
}) {
  const image = mainImage(item);
  if (!image) return null;
  return (
    <Photo
      src={image}
      srcSet={item.main_image_srcset || undefined}
      sizes={sizes}
      priority={priority}
      className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
    />
  );
}

function PropertyCardInner({
  item,
  variant = "card",
  priority = false,
}: PropertyCardProps) {
  const { locale, t } = useLocale();
  // Bez zdjęcia — gradient w kolorach biura.
  const fallbackClass = mainImage(item)
    ? ""
    : "bg-gradient-to-br from-primary to-secondary";
  const typeLabel = propertyTypeLabel(String(item.property_type), locale);
  const txLabel = transactionLabel(String(item.transaction_type), locale);
  const rooms = (n: number) => t("property.rooms", { n });
  const price = formatPrice(item.price, String(item.currency), locale);

  if (variant === "compact") {
    return (
      <Link
        href={`/oferty/${item.slug}`}
        className="group flex items-stretch gap-3 overflow-hidden rounded-agency border border-primary/10 bg-background p-2 text-left transition hover:border-accent/40 hover:shadow-sm"
      >
        <div
          className={`relative h-20 w-24 shrink-0 overflow-hidden rounded-[calc(var(--agency-radius)*0.6)] ${fallbackClass}`}
          aria-hidden
        >
          <CardImage item={item} sizes="96px" priority={priority} />
        </div>
        <div className="min-w-0 flex-1 py-0.5">
          <p className="text-[11px] font-medium uppercase tracking-wide text-foreground/45">
            {txLabel} · {typeLabel}
          </p>
          <h2 className="truncate font-heading text-sm font-semibold text-primary group-hover:text-secondary">
            {item.title}
          </h2>
          <p className="truncate text-xs text-foreground/55">
            {metaLine(item, rooms)}
          </p>
          <p className="text-sm font-semibold text-secondary">{price}</p>
        </div>
      </Link>
    );
  }

  const large = variant === "large";

  return (
    <Link
      href={`/oferty/${item.slug}`}
      className="group overflow-hidden rounded-agency border border-primary/10 bg-background text-left shadow-sm transition duration-300 hover:-translate-y-1 hover:border-accent/50 hover:shadow-lg"
    >
      <div
        className={`relative flex items-end overflow-hidden p-3 ${large ? "h-64" : "h-40"} ${fallbackClass}`}
      >
        <CardImage
          item={item}
          // Szerokość karty na stronie (kontener ma ograniczoną szerokość).
          sizes={
            large
              ? "(min-width: 1024px) 560px, 100vw"
              : "(min-width: 1024px) 380px, (min-width: 640px) 45vw, 100vw"
          }
          priority={priority}
        />
        <div className="relative flex w-full flex-wrap items-end justify-between gap-2">
          <Badges typeLabel={typeLabel} txLabel={txLabel} />
        </div>
      </div>
      <div className={large ? "space-y-2 p-6" : "space-y-1 p-4"}>
        <h2
          className={`font-heading font-semibold text-primary group-hover:text-secondary ${large ? "text-xl" : "text-base"}`}
        >
          {item.title}
        </h2>
        <p className="text-sm text-foreground/55">{metaLine(item, rooms)}</p>
        {large && item.description_short ? (
          <p className="line-clamp-2 text-sm leading-relaxed text-foreground/65">
            {item.description_short}
          </p>
        ) : null}
        <p
          className={`mt-2 border-t border-primary/10 pt-3 font-heading font-semibold text-primary ${large ? "text-xl" : "text-lg"}`}
        >
          {price}
        </p>
      </div>
    </Link>
  );
}

/** Karta oferty z serduszkiem „ulubione” w prawym górnym rogu. */
export function PropertyCard(props: PropertyCardProps) {
  const compact = props.variant === "compact";
  return (
    <div className="relative h-full [&>a]:h-full">
      <PropertyCardInner {...props} />
      <FavoriteButton
        id={Number(props.item.id)}
        className={compact ? "absolute right-2 top-2 !h-7 !w-7" : "absolute right-3 top-3"}
      />
    </div>
  );
}
