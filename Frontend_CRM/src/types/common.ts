/** Znacznik soft-delete w modelach Django. */
export type SoftDelete = {
  deleted_at: string | null;
};

export type Timestamps = {
  created_at: string;
  updated_at: string;
};

export type Paginated<T> = {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
};

/** Punkt GeoJSON — [długość, szerokość] wg RFC 7946. */
export type GeoJsonPoint = {
  type: "Point";
  coordinates: [number, number];
};

export type CurrencyCode = "PLN" | "EUR" | "USD" | "GBP" | "CHF";

export type DictionaryItem = {
  id: number;
  name: string;
  slug: string;
};
