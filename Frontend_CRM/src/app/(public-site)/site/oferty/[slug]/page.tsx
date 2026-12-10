import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FavoriteButton } from "@/components/site/offers/FavoriteButton";
import { OfferTracker } from "@/components/site/offers/OfferTracker";
import { LockedMap } from "@/components/site/offers/LockedMap";
import { LeadForm } from "@/components/site/offers/LeadForm";
import { PropertyDescriptionHtml } from "@/components/site/offers/PropertyDescriptionHtml";
import { PropertyGallery } from "@/components/site/offers/PropertyGallery";
import {
  formatPrice,
  propertyTypeLabel,
  transactionLabel,
} from "@/lib/site/property-ui";
import { translate } from "@/lib/i18n";
import { getServerLocale } from "@/lib/i18n/server";
import { propertyMeta } from "@/lib/site/seo";
import { getAgency, getProperty } from "@/lib/site/tenant";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const tenant = await getAgency();
  const property = await getProperty(slug);
  if (!tenant || !property) return { title: slug };
  return propertyMeta({ agency: tenant.agency, host: tenant.host, property });
}

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  if (value === null || value === undefined || value === "") return null;
  return (
    <div className="flex justify-between gap-4 border-b border-primary/8 py-2 text-sm">
      <dt className="text-foreground/50">{label}</dt>
      <dd className="text-right font-medium text-foreground">{value}</dd>
    </div>
  );
}

function asList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((v) =>
    typeof v === "string" ? v : ((v as { name?: string })?.name ?? String(v)),
  );
}

export default async function PublicPropertyDetailPage({ params }: Props) {
  const { slug } = await params;
  const [tenant, property, locale] = await Promise.all([
    getAgency(),
    getProperty(slug),
    getServerLocale(),
  ]);
  if (!property) notFound();

  const t = (key: string, vars?: Record<string, string | number>) =>
    translate(locale, key, vars);
  const pd = (key: string) => t(`public.propertyDetail.${key}`);
  /** Zwraca opis znanej wartości (np. finish.good), a nieznane zostawia bez zmian */
  const val = (group: string, value: unknown) => {
    if (value === null || value === undefined || value === "") return null;
    const raw = String(value);
    const key = `public.propertyDetail.values.${group}.${raw.toLowerCase()}`;
    const label = t(key);
    return label === key ? raw : label;
  };
  const statusLabel = (status: unknown) => {
    const key = `property.status.${String(status)}`;
    const label = t(key);
    return label === key ? String(status) : label;
  };

  const coords = property.location?.coordinates?.coordinates;
  const showExact = Boolean(property.location?.show_exact_location);
  const mapUrl =
    coords && coords.length >= 2
      ? showExact
        ? `https://www.openstreetmap.org/export/embed.html?bbox=${coords[0] - 0.008}%2C${coords[1] - 0.006}%2C${coords[0] + 0.008}%2C${coords[1] + 0.006}&layer=mapnik&marker=${coords[1]}%2C${coords[0]}`
        : `https://www.openstreetmap.org/export/embed.html?bbox=${coords[0] - 0.04}%2C${coords[1] - 0.03}%2C${coords[0] + 0.04}%2C${coords[1] + 0.03}&layer=mapnik`
      : null;

  const addressLine = [
    property.location?.street &&
      [
        property.location.street,
        property.location.show_building_number
          ? property.location.building_number
          : null,
      ]
        .filter(Boolean)
        .join(" "),
    property.location?.district,
    property.location?.city,
  ]
    .filter(Boolean)
    .join(", ");

  const heating = asList(property.heating);
  const features = asList(property.features);
  const security = asList(property.security);
  const docs = (property.documents ?? []).filter((d) => d.is_public);

  return (
    <article className="space-y-10">
      <OfferTracker propertyId={Number(property.id)} />
      <Link
        href="/oferty"
        className="inline-flex text-sm text-foreground/55 transition-colors hover:text-primary"
      >
        ← {pd("back")}
      </Link>

      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-medium uppercase tracking-wider text-accent">
            {[
              transactionLabel(String(property.transaction_type), locale),
              propertyTypeLabel(String(property.property_type), locale),
              property.location?.city,
              property.location?.district,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="flex items-start justify-between gap-3">
          <h1 className="font-heading text-3xl font-semibold text-primary sm:text-4xl">
            {property.title}
          </h1>
          <FavoriteButton id={Number(property.id)} className="shrink-0 border border-primary/15" />
        </div>
        <p className="text-2xl font-semibold text-secondary">
          {formatPrice(property.price, String(property.currency), locale)}
          <span className="ml-3 text-base font-normal text-foreground/50">
            {property.area} m²
            {property.rooms
              ? ` · ${t("property.rooms", { n: property.rooms })}`
              : ""}
          </span>
        </p>
      </header>

      <div className="grid gap-8 lg:grid-cols-[1.35fr_0.9fr]">
        <div className="space-y-8">
          <PropertyGallery
            items={property.gallery ?? []}
            title={property.title}
          />

          <section className="space-y-3">
            <h2 className="font-heading text-xl font-semibold text-primary">
              {pd("description")}
            </h2>
            <PropertyDescriptionHtml
              description={property.description || ""}
              emptyLabel={t("public.noDescription")}
            />
          </section>

          <section>
            <h2 className="font-heading text-xl font-semibold text-primary">
              {pd("details")}
            </h2>
            <dl className="mt-3">
              <DetailRow
                label={pd("type")}
                value={propertyTypeLabel(
                  String(property.property_type),
                  locale,
                )}
              />
              <DetailRow
                label={pd("transaction")}
                value={transactionLabel(
                  String(property.transaction_type),
                  locale,
                )}
              />
              <DetailRow
                label={pd("status")}
                value={statusLabel(property.status)}
              />
              <DetailRow label={pd("area")} value={`${property.area} m²`} />
              {property.flat ? (
                <>
                  <DetailRow label={pd("rooms")} value={property.flat.rooms} />
                  <DetailRow label={pd("floor")} value={property.flat.floor} />
                  <DetailRow
                    label={pd("totalFloors")}
                    value={property.flat.total_floors}
                  />
                  <DetailRow
                    label={pd("market")}
                    value={val("market", property.flat.market_type)}
                  />
                  <DetailRow
                    label={pd("finish")}
                    value={val("finish", property.flat.finish)}
                  />
                  <DetailRow
                    label={pd("year")}
                    value={property.flat.build_year}
                  />
                  <DetailRow
                    label={pd("ownership")}
                    value={val("ownership", property.flat.ownership)}
                  />
                </>
              ) : null}
              {property.house ? (
                <>
                  <DetailRow
                    label={pd("plotArea")}
                    value={
                      property.house.plot_area
                        ? `${property.house.plot_area} m²`
                        : null
                    }
                  />
                  <DetailRow
                    label={pd("roof")}
                    value={val("roof", property.house.roof)}
                  />
                  <DetailRow
                    label={pd("buildingType")}
                    value={val("buildingType", property.house.building_type)}
                  />
                  <DetailRow
                    label={pd("floors")}
                    value={property.house.floors}
                  />
                  <DetailRow
                    label={pd("year")}
                    value={property.house.build_year}
                  />
                  <DetailRow
                    label={pd("finish")}
                    value={val("finish", property.house.finish)}
                  />
                </>
              ) : null}
              {property.plot ? (
                <>
                  <DetailRow
                    label={pd("plotType")}
                    value={val("plotType", property.plot.plot_type)}
                  />
                  <DetailRow
                    label={pd("shape")}
                    value={val("shape", property.plot.shape)}
                  />
                  <DetailRow
                    label={pd("mpzp")}
                    value={val("yesNo", property.plot.mpzp)}
                  />
                  <DetailRow
                    label={pd("wz")}
                    value={val("yesNo", property.plot.wz)}
                  />
                  <DetailRow
                    label={pd("access")}
                    value={val("access", property.plot.road_access)}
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
              <LockedMap
                src={mapUrl}
                title={pd("location")}
                hint={pd("mapClickHint")}
              />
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
                      {doc.name} ({doc.category})
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          {property.agent ? (
            <div className="rounded-agency border border-primary/10 p-5 shadow-sm">
              <h2 className="font-heading text-lg font-semibold text-primary">
                {t("crm.roles.agent")}
              </h2>
              <div className="mt-3 flex items-center gap-3">
                {property.agent.photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={property.agent.photo_url}
                    alt=""
                    className="h-12 w-12 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                    {property.agent.first_name?.charAt(0) || "A"}
                  </span>
                )}
                <div>
                  <p className="font-medium text-foreground">
                    {property.agent.first_name} {property.agent.last_name}
                  </p>
                  {property.agent.email ? (
                    <a
                      href={`mailto:${property.agent.email}`}
                      className="text-sm text-foreground/55 hover:text-primary"
                    >
                      {property.agent.email}
                    </a>
                  ) : null}
                </div>
              </div>
            </div>
          ) : tenant ? (
            <div className="rounded-agency border border-primary/10 p-5 text-sm text-foreground/60 shadow-sm">
              {pd("agencyContact")}{" "}
              <a
                href={`mailto:${tenant.agency.email}`}
                className="text-primary"
              >
                {tenant.agency.email}
              </a>
            </div>
          ) : null}
          <div className="rounded-agency border border-primary/10 p-5 shadow-sm">
            <h2 className="font-heading text-lg font-semibold text-primary">
              {t("public.lead.title")}
            </h2>
            <p className="mt-1 text-sm text-foreground/55">{pd("leadNote")}</p>
            <div className="mt-4">
              <LeadForm
                propertyId={property.id}
                propertyTitle={property.title}
              />
            </div>
          </div>
        </aside>
      </div>
    </article>
  );
}
