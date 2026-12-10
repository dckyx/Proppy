/** Geokodowanie adresów przez Nominatim (domyślnie tylko Polska) */

export type GeocodeResult = {
  lat: number;
  lng: number;
  displayName: string;
  city: string;
  district?: string;
  street?: string;
  buildingNumber?: string;
  postalCode?: string;
};

type NominatimAddress = {
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  county?: string;
  suburb?: string;
  neighbourhood?: string;
  city_district?: string;
  borough?: string;
  road?: string;
  pedestrian?: string;
  house_number?: string;
  postcode?: string;
  state?: string;
};

type NominatimItem = {
  lat: string;
  lon: string;
  display_name: string;
  address?: NominatimAddress;
};

/** Identyfikacja aplikacji w zapytaniach do Nominatim (nazwa i prawdziwy kontakt) */
const UA =
  process.env.OUTBOUND_USER_AGENT ??
  "Proppy/1.0 (+mailto:kontakt@proppy-crm.tech)";

function pickCity(item: NominatimItem): string {
  const a = item.address;
  return (
    a?.city ||
    a?.town ||
    a?.village ||
    a?.municipality ||
    a?.county ||
    item.display_name.split(",")[0]?.trim() ||
    ""
  );
}

function pickDistrict(item: NominatimItem): string {
  const a = item.address;
  return a?.suburb || a?.neighbourhood || a?.city_district || a?.borough || "";
}

function pickStreet(item: NominatimItem): string {
  const a = item.address;
  return a?.road || a?.pedestrian || "";
}

function toResult(item: NominatimItem): GeocodeResult {
  return {
    lat: Number(item.lat),
    lng: Number(item.lon),
    displayName: item.display_name,
    city: pickCity(item),
    district: pickDistrict(item) || undefined,
    street: pickStreet(item) || undefined,
    buildingNumber: item.address?.house_number || undefined,
    postalCode: item.address?.postcode || undefined,
  };
}

async function nominatimSearch(
  query: string,
  limit: number,
): Promise<GeocodeResult[]> {
  const q = query.trim();
  if (!q) return [];

  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", q);
  url.searchParams.set("format", "json");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("countrycodes", "pl");

  const res = await fetch(url.toString(), {
    headers: {
      Accept: "application/json",
      "User-Agent": UA,
    },
    cache: "no-store",
  });
  if (!res.ok) return [];

  const data = (await res.json()) as NominatimItem[];
  return (data || []).map(toResult);
}

export async function geocodeCity(
  query: string,
): Promise<GeocodeResult | null> {
  const results = await nominatimSearch(query, 1);
  return results[0] ?? null;
}

/** Podpowiedzi adresów */
export async function suggestAddresses(
  query: string,
  limit = 6,
): Promise<GeocodeResult[]> {
  return nominatimSearch(query, Math.min(Math.max(limit, 1), 10));
}

export async function reverseGeocode(
  lat: number,
  lng: number,
): Promise<GeocodeResult | null> {
  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.searchParams.set("lat", String(lat));
  url.searchParams.set("lon", String(lng));
  url.searchParams.set("format", "json");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("zoom", "18");

  const res = await fetch(url.toString(), {
    headers: {
      Accept: "application/json",
      "User-Agent": UA,
    },
    cache: "no-store",
  });
  if (!res.ok) return null;

  const data = (await res.json()) as NominatimItem & { error?: string };
  if (!data?.lat || data.error) return null;

  return toResult(data);
}
