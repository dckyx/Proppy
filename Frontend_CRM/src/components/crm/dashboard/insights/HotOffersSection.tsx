/**
 * Pulpit: gorące oferty.
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { HotOfferBadge, hotOfferFrameClass } from "@/components/shared/HotOfferMark";
import { Building2 } from "@/components/crm/icons";
import { getDashboardHotOffers, type HotOffer } from "@/lib/crm/dashboard";
import { formatPrice } from "@/lib/crm/property-labels";
import { Photo } from "@/components/ui/Photo";
import { PanelEmpty, PanelError, PanelLoading } from "../asyncState";
import { SectionHeader } from "./insights-utils";

export function HotOffersSection({ admin }: { admin: boolean }) {
  const [offers, setOffers] = useState<HotOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    void getDashboardHotOffers()
      .then((r) => setOffers(r.offers))
      .catch((e) => {
        setOffers([]);
        setError(
          e instanceof Error ? e.message : "Nie udało się pobrać ofert.",
        );
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <section className="rounded-agency border border-primary/10 bg-background p-4 sm:p-5">
      <SectionHeader
        title={admin ? "Popularne oferty" : "Twoje popularne oferty"}
        description="Aktywne oferty z największą liczbą prezentacji, leadów i spotkań."
        actions={
          <Link
            href="/crm/properties"
            className="text-sm font-medium text-primary hover:underline"
          >
            Wszystkie oferty
          </Link>
        }
      />

      {loading ? (
        <PanelLoading label="Ładowanie ofert…" />
      ) : error ? (
        <PanelError message={error} onRetry={load} />
      ) : offers.length === 0 ? (
        <PanelEmpty>
          Brak ofert z aktywnością. Pojawią się tu po pierwszych zgłoszeniach,
          prezentacjach lub spotkaniach.
        </PanelEmpty>
      ) : (
        <ul className="divide-y divide-primary/8">
          {offers.map((offer) => (
            <li key={offer.id}>
              <Link
                href={`/crm/properties/${offer.id}`}
                className={[
                  "flex gap-3 rounded-agency border border-transparent py-3 pl-1 pr-2 transition-colors hover:bg-primary/[0.03] sm:gap-4",
                  hotOfferFrameClass(true),
                ].join(" ")}
              >
                <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-md bg-muted sm:h-20 sm:w-28">
                  {offer.image_url ? (
                    <Photo
                      src={offer.image_url}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="flex h-full items-center justify-center text-foreground/25">
                      <Building2 size={20} strokeWidth={1.5} aria-hidden />
                    </span>
                  )}
                  <HotOfferBadge className="absolute left-1 top-1" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-primary">
                    {offer.title}
                  </p>
                  <p className="mt-0.5 text-sm text-foreground/70">
                    {formatPrice(offer.price, offer.currency)}
                    {offer.city ? ` · ${offer.city}` : ""}
                  </p>
                  <p className="mt-1 text-xs text-foreground/45">
                    {[
                      offer.metrics.viewings
                        ? `${offer.metrics.viewings} prezentacji`
                        : null,
                      offer.metrics.leads
                        ? `${offer.metrics.leads} leadów`
                        : null,
                      offer.metrics.appointments
                        ? `${offer.metrics.appointments} spotkań`
                        : null,
                      offer.agent_name && admin
                        ? `agent: ${offer.agent_name}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
