/** Szkielety ładowania strony publicznej */
import { translate } from "@/lib/i18n";
import { getServerLocale } from "@/lib/i18n/server";

export async function PublicListingsSkeleton() {
  const locale = await getServerLocale();
  return (
    <div
      className="space-y-8"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span className="sr-only">{translate(locale, "public.loadingOffers")}</span>
      <div className="space-y-2">
        <div className="h-9 w-40 animate-pulse rounded-agency bg-primary/10" />
        <div className="h-4 w-64 animate-pulse rounded-agency bg-primary/8" />
      </div>
      <div className="h-64 animate-pulse rounded-agency bg-primary/8 sm:h-80" />
      <div className="h-24 animate-pulse rounded-agency bg-primary/8" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="space-y-3 rounded-agency border border-primary/10 p-3"
          >
            <div className="aspect-[4/3] animate-pulse rounded-agency bg-primary/10" />
            <div className="h-4 w-[75%] animate-pulse rounded bg-primary/10" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-primary/8" />
          </div>
        ))}
      </div>
    </div>
  );
}

export async function PublicPageSkeleton() {
  const locale = await getServerLocale();
  return (
    <div
      className="space-y-6 py-8"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span className="sr-only">{translate(locale, "public.loadingPage")}</span>
      <div className="h-10 w-56 animate-pulse rounded-agency bg-primary/10" />
      <div className="h-4 w-full max-w-xl animate-pulse rounded-agency bg-primary/8" />
      <div className="h-4 w-full max-w-lg animate-pulse rounded-agency bg-primary/8" />
      <div className="mt-8 h-48 animate-pulse rounded-agency bg-primary/8" />
    </div>
  );
}
