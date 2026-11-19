/**
 * Wybór oferty z wyszukiwarką (tytuł, miasto, ulica) i miniaturą zdjęcia.
 * Pracuje na id oferty; dane wybranej oferty dociąga sam.
 */
"use client";

import { useEffect, useState } from "react";
import { Building2 } from "@/components/crm/icons";
import { SearchPicker, type SearchPickerProps } from "@/components/crm/ui";
import { Photo } from "@/components/ui/Photo";
import {
  getProperty,
  listProperties,
  type CrmPropertyListItem,
} from "@/lib/crm/properties";
import { formatPrice } from "@/lib/crm/property-labels";

type PropertyPickerProps = Pick<
  SearchPickerProps<CrmPropertyListItem>,
  | "label"
  | "placeholder"
  | "hint"
  | "error"
  | "disabled"
  | "autoFocus"
  | "className"
  | "clearable"
  | "emptyText"
> & {
  value: number | null;
  onChange: (id: number | null, property: CrmPropertyListItem | null) => void;
  /** Np. "active" — tylko oferty, które można pokazać klientom. */
  status?: string;
  /** Tylko oferty danego właściciela. */
  owner?: number;
  /** Pozycje z gotowej listy zamiast zapytania do API. */
  options?: CrmPropertyListItem[];
};

function PropertyThumb({ property }: { property: CrmPropertyListItem }) {
  return (
    <span className="relative h-8 w-11 shrink-0 overflow-hidden rounded bg-primary/[0.06]">
      {property.main_image_url ? (
        <Photo
          src={property.main_image_url}
          srcSet={property.main_image_srcset || undefined}
          sizes="44px"
          className="h-full w-full object-cover"
        />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-foreground/25">
          <Building2 size={14} strokeWidth={1.5} aria-hidden />
        </span>
      )}
    </span>
  );
}

function describe(p: CrmPropertyListItem) {
  const place = [p.location?.city, p.location?.district, p.location?.street]
    .filter(Boolean)
    .join(", ");
  return [place, p.price != null ? formatPrice(p.price, p.currency) : null]
    .filter(Boolean)
    .join(" · ");
}

function matches(p: CrmPropertyListItem, query: string) {
  const text = [
    p.title,
    p.location?.city,
    p.location?.district,
    p.location?.street,
  ]
    .filter(Boolean)
    .join(" ")
    .toLocaleLowerCase("pl");
  return query
    .toLocaleLowerCase("pl")
    .split(/\s+/)
    .every((w) => text.includes(w));
}

export function PropertyPicker({
  value,
  onChange,
  status,
  owner,
  options,
  label = "Oferta",
  placeholder = "Szukaj po tytule, mieście lub ulicy…",
  emptyText = (q) =>
    q ? `Nie znaleziono oferty „${q}”.` : "Brak ofert do wyświetlenia.",
  ...rest
}: PropertyPickerProps) {
  const [selected, setSelected] = useState<CrmPropertyListItem | null>(null);
  const fromOptions = options?.find((p) => p.id === value) ?? null;
  const current =
    value == null
      ? null
      : (fromOptions ?? (selected?.id === value ? selected : null));

  useEffect(() => {
    if (value == null || fromOptions || selected?.id === value) return;
    let cancelled = false;
    getProperty(value)
      .then((p) => !cancelled && setSelected(p))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [value, fromOptions, selected?.id]);

  return (
    <SearchPicker<CrmPropertyListItem>
      {...rest}
      label={label}
      placeholder={placeholder}
      value={current}
      onChange={(p) => {
        setSelected(p);
        onChange(p?.id ?? null, p);
      }}
      searchKey={`${status ?? ""}:${owner ?? ""}:${options?.length ?? ""}`}
      search={async (q) =>
        options
          ? options.filter((p) => !q || matches(p, q))
          : (
              await listProperties({
                q: q || undefined,
                status,
                owner,
                archived: owner ? "include" : undefined,
              })
            ).results
      }
      getKey={(p) => p.id}
      getLabel={(p) => p.title}
      getDescription={describe}
      renderLeading={(p) => <PropertyThumb property={p} />}
      emptyText={emptyText}
      failedText="Nie udało się pobrać ofert."
    />
  );
}
