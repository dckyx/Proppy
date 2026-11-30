/** Wspólna obudowa stron publicznych edytowanych modułami (przy ?edit=1 ładuje podgląd edytora) */
import {
  SiteModulesRenderer,
  type ListingData,
} from "@/components/site/modules/SiteModulesRenderer";
import { SitePreviewClient } from "@/components/site/editor/SitePreviewClient";
import {
  filtersFromSearchParams,
  filtersToSearchParams,
  hasMapArea,
  withoutMapArea,
  type PropertyFilters,
} from "@/lib/site/property-ui";
import type { OffersMapArea } from "@/lib/site/offers-map-area";
import { filterProperties } from "@/lib/site/offers-filters";
import { normalizeSiteLayout, type SitePageKey } from "@/lib/site/layout";
import { translate } from "@/lib/i18n";
import { getServerLocale } from "@/lib/i18n/server";
import { getAgency, getProperties, getTeam } from "@/lib/site/tenant";

type RawSearchParams = { [key: string]: string | string[] | undefined };

/** Filtry ofert z adresu (?property_type=flat&city=...) */
function toFilters(raw: RawSearchParams): PropertyFilters {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    if (key === "edit") continue;
    if (typeof value === "string" && value) qs.set(key, value);
  }
  return filtersFromSearchParams(qs);
}

/** Katalog ofert (status=all) i filtrowanie po stronie serwera */
async function loadListingData(
  page: SitePageKey,
  sp: RawSearchParams,
  editing: boolean,
): Promise<ListingData> {
  if (page !== "offers") {
    return { properties: await getProperties({ status: "active" }) };
  }
  const filters: PropertyFilters = editing ? {} : toFilters(sp);
  // publicznie pokazujemy tylko aktywne oferty
  const catalog = await getProperties({ status: "active" });
  const mapArea: OffersMapArea | null =
    !editing && hasMapArea(filters)
      ? {
          lat: Number(filters.lat),
          lng: Number(filters.lng),
          radiusKm: Number(filters.radius_km || 5),
        }
      : null;
  const listFilters = withoutMapArea(filters);
  const properties = editing
    ? catalog
    : filterProperties(catalog, filters, mapArea);
  return {
    properties,
    mapProperties: catalog,
    filtersKey: filtersToSearchParams(filters).toString(),
    mapArea,
    initialFilters: listFilters,
  };
}

export async function renderEditableSitePage({
  page,
  searchParams,
}: {
  page: SitePageKey;
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const editing = sp.edit === "1";
  const [tenant, data, locale] = await Promise.all([
    getAgency(),
    loadListingData(page, sp, editing),
    getServerLocale(),
  ]);

  if (!tenant) {
    return (
      <p className="text-sm text-foreground/55">
        {translate(locale, "public.agencyNotFound")}
      </p>
    );
  }

  const layout = normalizeSiteLayout(
    tenant.agency.site_layout,
    tenant.agency.name,
  );
  const modules = layout.pages[page];
  // zespół pobieramy tylko wtedy, gdy strona ma moduł "Zespół" (w edytorze zawsze)
  const team =
    editing || modules.some((m) => m.type === "team") ? await getTeam() : [];

  if (editing) {
    return (
      <SitePreviewClient
        initialModules={modules}
        agency={tenant.agency}
        locale={locale}
        team={team}
        {...data}
      />
    );
  }

  return (
    <SiteModulesRenderer
      modules={modules}
      agency={tenant.agency}
      locale={locale}
      team={team}
      {...data}
    />
  );
}
