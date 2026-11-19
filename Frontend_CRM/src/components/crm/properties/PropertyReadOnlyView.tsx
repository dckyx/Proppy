/**
 * Podgląd oferty tylko do odczytu - dla agenta, który nie jest jej opiekunem.
 * Układ i galeria (miniatury, strzałki, powiększanie) są takie jak na stronie
 * publicznej biura. Administrator i opiekun dostają pełny formularz edycji.
 */
"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ExternalLink } from "@/components/crm/icons";
import { PropertyDescriptionHtml } from "@/components/site/PropertyDescriptionHtml";
import { PropertyGallery } from "@/components/site/PropertyGallery";
import { Avatar, Badge } from "@/components/crm/ui";
import { useLocale } from "@/lib/i18n";
import {
  formatPrice,
  propertyTypeLabel,
  transactionLabel,
} from "@/lib/property-ui";
import type { CrmPropertyDetail } from "@/lib/crm/properties";
import { DOC_CATEGORY_LABELS } from "@/lib/crm/property-labels";

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  if (value === null || value === undefined || value === "") return null;
  return (
    <div className="flex justify-between gap-4 border-b border-primary/8 py-2 text-sm">
      <dt className="text-foreground/50">{label}</dt>
      <dd className="text-right font-medium text-foreground">{value}</dd>
    </div>
  );
}

function names(list: { name: string }[] | undefined): string[] {
  return (list ?? []).map((i) => i.name);
}

export function PropertyReadOnlyView({ prop }: { prop: CrmPropertyDetail }) {
  const { t, locale } = useLocale();
  const pd = (key: string) => t(`public.propertyDetail.${key}`);
  /** Etykieta znanej wartości (np. finish.good); nieznane zostają bez zmian. */
  const val = (group: string, value: unknown) => {
    if (value === null || value === undefined || value === "") return null;
    const raw = String(value);
    const key = `public.propertyDetail.values.${group}.${raw.toLowerCase()}`;
    const label = t(key);
    return label === key ? raw : label;
  };
  const statusKey = `property.status.${prop.status}`;
  const statusLabel = t(statusKey) === statusKey ? prop.status : t(statusKey);

  const loc = prop.location;
  const coords = loc?.coordinates?.coordinates;
  const showExact = Boolean(loc?.show_exact_location);
  const mapUrl =
    coords && coords.length >= 2
      ? showExact
        ? `https://www.openstreetmap.org/export/embed.html?bbox=${coords[0] - 0.008}%2C${coords[1] - 0.006}%2C${coords[0] + 0.008}%2C${coords[1] + 0.006}&layer=mapnik&marker=${coords[1]}%2C${coords[0]}`
        : `https://www.openstreetmap.org/export/embed.html?bbox=${coords[0] - 0.04}%2C${coords[1] - 0.03}%2C${coords[0] + 0.04}%2C${coords[1] + 0.03}&layer=mapnik`
      : null;
  const addressLine = [
    loc?.street &&
      [loc.street, loc.show_building_number ? loc.building_number : null]
        .filter(Boolean)
        .join(" "),
    loc?.district,
    loc?.city,
  ]
    .filter(Boolean)
    .join(", ");

  const heating = names(prop.heating);
  const features = names(prop.features);
  const security = names(prop.security);
  const docs = prop.documents.filter((d) => d.is_public);
  const flat = prop.flat as Record<string, unknown> | null;
  const house = prop.house as Record<string, unknown> | null;
  const plot = prop.plot as Record<string, unknown> | null;

  const agentName = prop.agent
    ? [prop.agent.first_name, prop.agent.last_name].filter(Boolean).join(" ") ||
      prop.agent.email
    : null;
  const ownerName = prop.owner
    ? [prop.owner.first_name, prop.owner.last_name].filter(Boolean).join(" ")
    : null;

  return (
    <article className="space-y-8 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/crm/properties"
          className="inline-flex text-sm text-foreground/55 transition-colors hover:text-primary"
        >
          ← Lista ofert
        </Link>
        {prop.slug ? (
          <Link
            href={`/oferty/${prop.slug}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
          >
            <ExternalLink size={14} strokeWidth={1.75} aria-hidden />
            Zobacz na stronie
          </Link>
        ) : null}
      </div>

      <div
        role="status"
        className="rounded-agency border border-sky-300 bg-sky-50 px-4 py-3 text-sm text-sky-900"
      >
        Podgląd tylko do odczytu. Ta oferta jest prowadzona przez{" "}
        <strong>{agentName ?? "innego agenta"}</strong>, więc edytować ją może
        tylko opiekun lub administrator.
      </div>

      <header className="space-y-3">
        <p className="text-sm font-medium uppercase tracking-wider text-accent">
          {[
            transactionLabel(prop.transaction_type, locale),
            propertyTypeLabel(prop.property_type, locale),
            loc?.city,
            loc?.district,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <h1 className="font-heading text-3xl font-semibold text-primary sm:text-4xl">
          {prop.title}
        </h1>
        <p className="text-2xl font-semibold text-secondary">
          {formatPrice(prop.price, prop.currency, locale)}
          <span className="ml-3 text-base font-normal text-foreground/50">
            {prop.area} m²
            {prop.rooms ? ` · ${t("property.rooms", { n: prop.rooms })}` : ""}
          </span>
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Badge>{statusLabel}</Badge>
          {prop.is_hot ? <Badge tone="warning">Gorąca oferta</Badge> : null}
        </div>
      </header>

      <div className="grid gap-8 lg:grid-cols-[1.35fr_0.9fr]">
        <div className="space-y-8">
          <PropertyGallery items={prop.gallery} title={prop.title} />

          <section className="space-y-3">
            <h2 className="font-heading text-xl font-semibold text-primary">
              {pd("description")}
            </h2>
            <PropertyDescriptionHtml description={prop.description || ""} />
          </section>

          <section>
            <h2 className="font-heading text-xl font-semibold text-primary">
              {pd("details")}
            </h2>
            <dl className="mt-3">
              <DetailRow
                label={pd("type")}
                value={propertyTypeLabel(prop.property_type, locale)}
              />
              <DetailRow
                label={pd("transaction")}
                value={transactionLabel(prop.transaction_type, locale)}
              />
              <DetailRow label={pd("status")} value={statusLabel} />
              <DetailRow label={pd("area")} value={`${prop.area} m²`} />
              {flat ? (
                <>
                  <DetailRow
                    label={pd("rooms")}
                    value={flat.rooms as ReactNode}
                  />
                  <DetailRow
                    label={pd("floor")}
                    value={flat.floor as ReactNode}
                  />
                  <DetailRow
                    label={pd("totalFloors")}
                    value={flat.total_floors as ReactNode}
                  />
                  <DetailRow
                    label={pd("market")}
                    value={val("market", flat.market_type)}
                  />
                  <DetailRow
                    label={pd("finish")}
                    value={val("finish", flat.finish)}
                  />
                  <DetailRow
                    label={pd("year")}
                    value={flat.build_year as ReactNode}
                  />
                  <DetailRow
                    label={pd("ownership")}
                    value={val("ownership", flat.ownership)}
                  />
                </>
              ) : null}
              {house ? (
                <>
                  <DetailRow
                    label={pd("plotArea")}
                    value={house.plot_area ? `${house.plot_area} m²` : null}
                  />
                  <DetailRow
                    label={pd("roof")}
                    value={val("roof", house.roof)}
                  />
                  <DetailRow
                    label={pd("buildingType")}
                    value={val("buildingType", house.building_type)}
                  />
                  <DetailRow
                    label={pd("floors")}
                    value={house.floors as ReactNode}
                  />
                  <DetailRow
                    label={pd("year")}
                    value={house.build_year as ReactNode}
                  />
                  <DetailRow
                    label={pd("finish")}
                    value={val("finish", house.finish)}
                  />
                </>
              ) : null}
              {plot ? (
                <>
                  <DetailRow
                    label={pd("plotType")}
                    value={val("plotType", plot.plot_type)}
                  />
                  <DetailRow
                    label={pd("shape")}
                    value={val("shape", plot.shape)}
                  />
                  <DetailRow
                    label={pd("mpzp")}
                    value={val("yesNo", plot.mpzp)}
                  />
                  <DetailRow label={pd("wz")} value={val("yesNo", plot.wz)} />
                  <DetailRow
                    label={pd("access")}
                    value={val("access", plot.road_access)}
                  />
                </>
              ) : null}
              {heating.length ? (
                <DetailRow label={pd("heating")} value={heating.join(", ")} />
              ) : null}
              {features.length ? (
                <DetailRow
                  label={pd("amenities")}
                  value={features.join(", ")}
                />
              ) : null}
              {security.length ? (
                <DetailRow label={pd("security")} value={security.join(", ")} />
              ) : null}
            </dl>
          </section>

          {mapUrl ? (
            <section className="space-y-3">
              <h2 className="font-heading text-xl font-semibold text-primary">
                {pd("location")}
              </h2>
              <div className="overflow-hidden rounded-agency border border-primary/10">
                <iframe
                  title={pd("location")}
                  src={mapUrl}
                  className="h-64 w-full"
                  loading="lazy"
                />
              </div>
              <p className="text-sm text-foreground/55">
                {addressLine ||
                  (showExact ? pd("locationExact") : pd("locationApprox"))}
              </p>
            </section>
          ) : null}

          {docs.length > 0 ? (
            <section className="space-y-3">
              <h2 className="font-heading text-xl font-semibold text-primary">
                {pd("documents")}
              </h2>
              <ul className="space-y-2">
                {docs.map((doc) => (
                  <li key={doc.id}>
                    <a
                      href={doc.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                    >
                      {doc.name} (
                      {DOC_CATEGORY_LABELS[doc.category] ?? doc.category})
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-agency border border-primary/10 p-5 shadow-sm">
            <h2 className="font-heading text-lg font-semibold text-primary">
              Opiekun oferty
            </h2>
            {prop.agent && agentName ? (
              <div className="mt-3 space-y-2">
                <div className="flex items-center gap-3">
                  <Avatar name={agentName} size="lg" />
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">
                      {agentName}
                    </p>
                    <a
                      href={`mailto:${prop.agent.email}`}
                      className="block truncate text-sm text-foreground/55 hover:text-primary"
                    >
                      {prop.agent.email}
                    </a>
                  </div>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-sm text-foreground/50">
                Oferta nie ma przypisanego opiekuna.
              </p>
            )}
          </div>

          {ownerName ? (
            <div className="rounded-agency border border-primary/10 p-5 shadow-sm">
              <h2 className="font-heading text-lg font-semibold text-primary">
                Właściciel
              </h2>
              <p className="mt-2 text-sm font-medium text-foreground">
                {ownerName}
              </p>
              {prop.show_owner_contact && prop.owner?.phone ? (
                <p className="mt-1 text-sm text-foreground/60">
                  {prop.owner.phone}
                </p>
              ) : (
                <p className="mt-1 text-xs text-foreground/45">
                  Dane kontaktowe widzi opiekun oferty.
                </p>
              )}
            </div>
          ) : null}
        </aside>
      </div>
    </article>
  );
}
