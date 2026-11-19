"use client";

import Link from "next/link";
import { HotOfferBadge } from "@/components/HotOfferMark";
import { BedDouble, Building2, MapPin, Ruler } from "@/components/crm/icons";
import { Avatar, Badge, MetaItem } from "@/components/crm/ui";
import { NewViewerButton } from "@/components/crm/viewings/NewViewerButton";
import { Photo } from "@/components/ui/Photo";
import type { CrmPropertyListItem } from "@/lib/crm/properties";
import {
  formatPrice,
  PROPERTY_TYPE_LABELS,
  STATUS_LABELS,
  statusTone,
  TRANSACTION_LABELS,
} from "@/lib/crm/property-labels";
import type { PropertyStatus, PropertyType, TransactionType } from "@/types";

/** Karta oferty w siatce: zdjęcie, cena, najważniejsze parametry. */
export function PropertyListCard({
  property,
}: {
  property: CrmPropertyListItem;
}) {
  const deleted = Boolean(property.deleted_at);
  const place = [property.location?.city, property.location?.district]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="group animate-row-in flex flex-col overflow-hidden rounded-agency border border-primary/10 bg-background shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-md">
      <Link
        href={`/crm/properties/${property.id}`}
        className="flex flex-1 flex-col"
      >
        <div className="relative aspect-[16/10] overflow-hidden bg-primary/[0.06]">
          {property.main_image_url ? (
            <Photo
              src={property.main_image_url}
              srcSet={property.main_image_srcset || undefined}
              sizes="(min-width: 1536px) 330px, (min-width: 1280px) 380px, (min-width: 640px) 45vw, 100vw"
              className={[
                "h-full w-full object-cover transition duration-500 group-hover:scale-105",
                deleted ? "grayscale" : "",
              ].join(" ")}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-foreground/25">
              <Building2 size={36} strokeWidth={1.25} aria-hidden />
            </div>
          )}

          <div className="absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
            <Badge className="bg-background/95 text-primary shadow-sm">
              {TRANSACTION_LABELS[
                property.transaction_type as TransactionType
              ] ?? property.transaction_type}
            </Badge>
            {property.is_hot ? <HotOfferBadge /> : null}
          </div>

          <div className="absolute right-3 top-3">
            {deleted ? (
              <Badge tone="danger" className="bg-red-600 text-white shadow-sm">
                Usunięta
              </Badge>
            ) : (
              <span className="inline-flex rounded-full bg-background/95 shadow-sm">
                <Badge dot className={statusTone(property.status)}>
                  {STATUS_LABELS[property.status as PropertyStatus] ??
                    property.status}
                </Badge>
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-2 p-4">
          <p className="text-lg font-semibold tabular-nums text-primary">
            {formatPrice(property.price, property.currency)}
          </p>
          <h3 className="line-clamp-2 text-sm font-medium leading-snug text-foreground">
            {property.title}
          </h3>
          {place ? <MetaItem icon={MapPin}>{place}</MetaItem> : null}

          <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-primary/8 pt-3 text-xs text-foreground/65">
            <span>
              {PROPERTY_TYPE_LABELS[property.property_type as PropertyType] ??
                property.property_type}
            </span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Ruler
                size={13}
                strokeWidth={1.75}
                aria-hidden
                className="text-foreground/35"
              />
              {property.area} m²
            </span>
            {property.rooms ? (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <BedDouble
                  size={13}
                  strokeWidth={1.75}
                  aria-hidden
                  className="text-foreground/35"
                />
                {property.rooms}
              </span>
            ) : null}
          </div>

          {property.agent_name ? (
            <div className="flex items-center gap-2 text-xs text-foreground/55">
              <Avatar name={property.agent_name} size="sm" />
              <span className="truncate">{property.agent_name}</span>
            </div>
          ) : null}
        </div>
      </Link>
      {!deleted && canHostViewings(property.status) ? (
        <div className="border-t border-primary/8 bg-primary/[0.02] px-4 py-2">
          <NewViewerButton propertyId={property.id} />
        </div>
      ) : null}
    </div>
  );
}

export function canHostViewings(status: string) {
  return status === "active" || status === "reserved";
}
