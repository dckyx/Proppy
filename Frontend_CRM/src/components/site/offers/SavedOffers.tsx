/** Ulubione i ostatnio oglądane oferty (lista ID z localStorage, dane z publicznego API). */
"use client";

import { useEffect, useState } from "react";
import { PropertyCard } from "@/components/site/offers/PropertyCard";
import { useStoredConsent } from "@/lib/privacy/cookie-consent";
import { clearRecent, useFavorites, useRecent } from "@/lib/site/favorites";
import { copy, useLocale } from "@/lib/i18n";
import type { PropertyListItem } from "@/types";

function useOffers(ids: number[]): PropertyListItem[] | null {
  const key = ids.join(",");
  const [state, setState] = useState<{ key: string; items: PropertyListItem[] } | null>(null);
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    fetch(`/api/public/properties?ids=${key}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { results: [] }))
      .then((d: { results: PropertyListItem[] }) => {
        if (!cancelled) setState({ key, items: d.results });
      })
      .catch(() => {
        if (!cancelled) setState({ key, items: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [key]);
  if (!key) return [];
  return state?.key === key ? state.items : null;
}

export function SavedOffers() {
  const { locale } = useLocale();
  const favorites = useFavorites();
  const recent = useRecent();
  const { consent } = useStoredConsent();
  const favs = useOffers(favorites);
  const rec = useOffers(recent);
  const t = copy(locale, {
    pl: {
      title: "Ulubione oferty",
      empty: "Nie masz jeszcze ulubionych ofert. Kliknij serduszko przy ofercie, aby ją zapisać. Lista jest zapisana tylko w tej przeglądarce.",
      recent: "Ostatnio oglądane",
      recentOff: "Aby zapamiętywać ostatnio oglądane oferty, włącz cookies analityczne w ustawieniach cookies (ikona w lewym dolnym rogu).",
      clear: "Wyczyść historię",
      loading: "Ładowanie…",
    },
    en: {
      title: "Favourite offers",
      empty: "You have no favourite offers yet. Click the heart on an offer to save it. The list is stored only in this browser.",
      recent: "Recently viewed",
      recentOff: "To remember recently viewed offers, enable analytics cookies in the cookie settings (icon at the bottom left).",
      clear: "Clear history",
      loading: "Loading…",
    },
  });

  return (
    <div className="space-y-10">
      <section className="space-y-4">
        <h1 className="font-heading text-3xl font-semibold text-primary">{t.title}</h1>
        {favorites.length === 0 ? (
          <p className="text-foreground/65">{t.empty}</p>
        ) : favs === null ? (
          <p className="text-foreground/55">{t.loading}</p>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {favs.map((p) => (
              <PropertyCard key={p.id} item={p} />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-heading text-xl font-semibold text-primary">{t.recent}</h2>
          {consent?.analytics && recent.length > 0 ? (
            <button type="button" onClick={clearRecent} className="text-sm text-foreground/60 underline underline-offset-2 hover:text-primary">
              {t.clear}
            </button>
          ) : null}
        </div>
        {!consent?.analytics ? (
          <p className="text-sm text-foreground/60">{t.recentOff}</p>
        ) : recent.length === 0 ? null : rec === null ? (
          <p className="text-foreground/55">{t.loading}</p>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {rec.map((p) => (
              <PropertyCard key={p.id} item={p} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
