/** Widok klienta tylko do odczytu, dla agenta, który nie jest jego opiekunem */
"use client";

import Link from "next/link";
import { CrmPageHeader } from "@/components/crm/shell/CrmPageHeader";
import {
  Building2,
  Mail,
  MapPin,
  Phone,
  User,
  Users,
} from "@/components/crm/icons";
import {
  Avatar,
  Badge,
  buttonClass,
  MetaItem,
  SectionCard,
} from "@/components/crm/ui";
import type { CrmClientDetail } from "@/lib/crm/clients";
import type { CrmPropertyListItem } from "@/lib/crm/properties";
import { formatPrice, PROPERTY_TYPE_LABELS } from "@/lib/crm/property-labels";

const STATUS_LABELS: Record<string, string> = {
  lead: "Lead",
  active: "Aktywny",
  inactive: "Nieaktywny",
  archived: "Archiwum",
};

/** Adres złożony z osobnych pól: "ul. Ulica 12A, 00-001 Miasto" (puste części pomijamy) */
function formatClientAddress(client: CrmClientDetail): string {
  const street = (client.address_street || "").trim();
  const number = (client.address_house_number || "").trim();
  // "ul." dodajemy tylko, gdy ulica nie ma już własnego przedrostka (np. dane po migracji)
  const prefixed =
    street && !/^(ul\.|al\.|pl\.|os\.|aleja|plac|osiedle)\s/i.test(street)
      ? `ul. ${street}`
      : street;
  const line1 = [prefixed, number].filter(Boolean).join(" ");
  const line2 = [client.address_postal_code, client.address_city]
    .map((part) => (part || "").trim())
    .filter(Boolean)
    .join(" ");
  return [line1, line2].filter(Boolean).join(", ");
}

function range(
  min: number | null,
  max: number | null,
  unit: string,
): string | null {
  if (min == null && max == null) return null;
  const fmt = (n: number) => n.toLocaleString("pl-PL");
  if (min != null && max != null) return `${fmt(min)} – ${fmt(max)} ${unit}`;
  return min != null
    ? `od ${fmt(min)} ${unit}`
    : `do ${fmt(max as number)} ${unit}`;
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-0.5">
      <dt className="text-[11px] font-medium uppercase tracking-wide text-foreground/45">
        {label}
      </dt>
      <dd className="text-sm font-medium text-foreground">{value}</dd>
    </div>
  );
}

export function ClientReadOnlyView({
  client,
  properties,
}: {
  client: CrmClientDetail;
  properties: CrmPropertyListItem[];
}) {
  const name = `${client.first_name} ${client.last_name}`.trim() || "Klient";
  const req = client.requirements;
  const reqType = req?.property_type
    ? (PROPERTY_TYPE_LABELS[
        req.property_type as keyof typeof PROPERTY_TYPE_LABELS
      ] ?? req.property_type)
    : null;
  const price = range(req?.price_min ?? null, req?.price_max ?? null, "zł");
  const area = range(req?.area_min ?? null, req?.area_max ?? null, "m²");
  const places = (req?.locations ?? []).map((l) =>
    [l.city, l.district].filter(Boolean).join(", "),
  );

  return (
    <section className="space-y-6 pb-12">
      <CrmPageHeader
        title={name}
        description={[
          client.is_seller ? "Sprzedający" : null,
          client.is_buyer ? "Kupujący" : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        icon={User}
        actions={
          <Link href="/crm/clients" className={buttonClass("secondary")}>
            <Users size={15} strokeWidth={1.75} aria-hidden />
            Lista klientów
          </Link>
        }
      />

      <div
        role="status"
        className="rounded-agency border border-sky-300 bg-sky-50 px-4 py-3 text-sm text-sky-900"
      >
        Widok tylko do odczytu. Ten klient jest prowadzony przez{" "}
        <strong>{client.assigned_agent_name ?? "innego agenta"}</strong>, więc
        możesz go przeglądać, ale edytować może go tylko opiekun lub
        administrator.
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-6">
          <SectionCard title="Dane klienta">
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{STATUS_LABELS[client.status] ?? client.status}</Badge>
              {client.is_buyer ? <Badge tone="info">Kupujący</Badge> : null}
              {client.is_seller ? (
                <Badge tone="violet">Sprzedający</Badge>
              ) : null}
            </div>
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
              {client.email ? (
                <MetaItem icon={Mail}>{client.email}</MetaItem>
              ) : null}
              {client.phone ? (
                <MetaItem icon={Phone}>{client.phone}</MetaItem>
              ) : null}
              {formatClientAddress(client) ? (
                <MetaItem icon={MapPin}>{formatClientAddress(client)}</MetaItem>
              ) : null}
            </div>
            {client.notes ? (
              <div className="mt-4 space-y-1">
                <p className="text-[11px] font-medium uppercase tracking-wide text-foreground/45">
                  Notatki
                </p>
                <p className="whitespace-pre-line text-sm text-foreground/80">
                  {client.notes}
                </p>
              </div>
            ) : null}
          </SectionCard>

          {client.is_buyer ? (
            <SectionCard
              title="Wymagania"
            >
              {req ? (
                <>
                  <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                    {reqType ? (
                      <Fact label="Typ nieruchomości" value={reqType} />
                    ) : null}
                    {price ? <Fact label="Cena" value={price} /> : null}
                    {area ? <Fact label="Powierzchnia" value={area} /> : null}
                    {req.areas && req.areas.length > 0 ? (
                      <Fact
                        label="Obszary na mapie"
                        value={req.areas
                          .map(
                            (a) =>
                              `${a.label || `${a.lat.toFixed(2)}, ${a.lng.toFixed(2)}`} (${a.radius_km} km)`,
                          )
                          .join("; ")}
                      />
                    ) : null}
                  </dl>
                  {places.length > 0 ? (
                    <div className="mt-4 space-y-1.5">
                      <p className="text-[11px] font-medium uppercase tracking-wide text-foreground/45">
                        Lokalizacje
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {places.map((p, i) => (
                          <Badge key={`${p}-${i}`}>
                            <MapPin
                              size={11}
                              strokeWidth={1.75}
                              aria-hidden
                              className="mr-1 inline"
                            />
                            {p}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </>
              ) : (
                <p className="text-sm text-foreground/45">
                  Klient nie ma jeszcze wymagań.
                </p>
              )}
              <p className="mt-4 text-xs text-foreground/50">
                Dopasowane oferty: {client.matches_count}
              </p>
            </SectionCard>
          ) : null}

          {properties.length > 0 ? (
            <SectionCard title="Oferty klienta">
              <ul className="divide-y divide-primary/8">
                {properties.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between gap-3 py-2 text-sm"
                  >
                    <Link
                      href={`/crm/properties/${p.id}`}
                      className="flex min-w-0 items-center gap-2 text-primary hover:underline"
                    >
                      <Building2
                        size={14}
                        strokeWidth={1.75}
                        aria-hidden
                        className="shrink-0 text-foreground/40"
                      />
                      <span className="truncate">{p.title}</span>
                    </Link>
                    <span className="shrink-0 tabular-nums text-xs text-foreground/55">
                      {formatPrice(p.price, p.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            </SectionCard>
          ) : null}
        </div>

        <aside className="space-y-6">
          <SectionCard title="Opiekun klienta">
            {client.assigned_agent_name ? (
              <div className="flex items-center gap-3">
                <Avatar name={client.assigned_agent_name} size="md" />
                <p className="truncate text-sm font-medium text-foreground">
                  {client.assigned_agent_name}
                </p>
              </div>
            ) : (
              <p className="text-sm text-foreground/50">
                Klient nie ma przypisanego opiekuna.
              </p>
            )}
          </SectionCard>
        </aside>
      </div>
    </section>
  );
}
