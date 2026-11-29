/**
 * Lista nieruchomości w CRM — filtry, widok kart (zdjęcia) lub tabeli.
 *
 * Dane z lib/crm/properties; admin może podglądać usunięte rekordy.
 */
"use client";

import { PropertyStatusBadge } from "@/components/crm/properties/PropertyStatusBadge";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CrmPageHeader } from "@/components/crm/shell/CrmPageHeader";
import { useAuth } from "@/components/crm/auth/AuthProvider";
import { HotOfferIcon, hotOfferFrameClass } from "@/components/shared/HotOfferMark";
import {
  Building2,
  LayoutGrid,
  List,
  MapPin,
  Plus,
} from "@/components/crm/icons";
import { PropertyListCard } from "@/components/crm/properties/PropertyListCard";
import { Photo } from "@/components/ui/Photo";
import {
  Badge,
  buttonClass,
  CardGridSkeleton,
  checkboxClass,
  DataTable,
  EmptyState,
  FilterBar,
  FilterSelect,
  SearchField,
  SegmentedControl,
  useToast,
} from "@/components/crm/ui";
import { listProperties, type CrmPropertyListItem } from "@/lib/crm/properties";
import {
  formatPrice,
  PROPERTY_TYPE_LABELS,
  TRANSACTION_LABELS,
} from "@/lib/crm/property-labels";
import type { PropertyType, TransactionType } from "@/types";

type ViewMode = "cards" | "table";

const VIEW_OPTIONS = [
  { value: "cards" as const, label: "Karty", icon: LayoutGrid },
  { value: "table" as const, label: "Tabela", icon: List },
];

const TYPE_OPTIONS = [
  { value: "flat", label: "Mieszkanie" },
  { value: "house", label: "Dom" },
  { value: "plot", label: "Działka" },
];

const TRANSACTION_OPTIONS = [
  { value: "sale", label: "Sprzedaż" },
  { value: "rent", label: "Wynajem" },
  { value: "lease", label: "Dzierżawa" },
];

const STATUS_OPTIONS = [
  { value: "draft", label: "Szkic" },
  { value: "active", label: "Aktywna" },
  { value: "reserved", label: "Rezerwacja" },
  { value: "sold", label: "Sprzedana" },
  { value: "rented", label: "Wynajęta" },
  { value: "archived", label: "Archiwum" },
];

export default function CrmPropertiesPage() {
  const router = useRouter();
  const { isAdmin } = useAuth();
  const { error } = useToast();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<CrmPropertyListItem[]>([]);
  const [view, setView] = useState<ViewMode>("cards");
  const [q, setQ] = useState("");
  const [propertyType, setPropertyType] = useState("");
  const [transactionType, setTransactionType] = useState("");
  const [status, setStatus] = useState("");
  const [showDeleted, setShowDeleted] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  // Agent domyślnie widzi swoje oferty (może przełączyć na wszystkie); admin - wszystkie.
  const defaultMine = !isAdmin;
  const [mine, setMine] = useState(defaultMine);

  const hasActiveFilters = Boolean(
    q ||
    propertyType ||
    transactionType ||
    status ||
    showDeleted ||
    showArchived ||
    mine !== defaultMine,
  );

  function resetFilters() {
    setQ("");
    setPropertyType("");
    setTransactionType("");
    setStatus("");
    setShowDeleted(false);
    setShowArchived(false);
    setMine(defaultMine);
  }

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const data = await listProperties({
          q: q || undefined,
          property_type: propertyType || undefined,
          transaction_type: transactionType || undefined,
          status: status || undefined,
          agent: mine ? "me" : undefined,
          only_deleted: isAdmin && showDeleted ? "1" : undefined,
          archived:
            showArchived || status === "archived" ? "include" : undefined,
        });
        setRows(data.results);
      } catch (e) {
        error(
          "Nie wczytano listy",
          e instanceof Error ? e.message : "Sprawdź API / logowanie.",
        );
        setRows([]);
      } finally {
        loadedOnce.current = true;
        setLoading(false);
      }
    },
    [
      q,
      propertyType,
      transactionType,
      status,
      mine,
      showDeleted,
      showArchived,
      isAdmin,
      error,
    ],
  );

  // Opóźnienie tylko przy zmianie filtrów (wpisywanie): pierwsze wczytanie rusza od razu.
  const loadedOnce = useRef(false);
  useEffect(() => {
    const delay = loadedOnce.current ? 200 : 0;
    const t = window.setTimeout(() => void load(), delay);
    return () => window.clearTimeout(t);
  }, [load]);

  // Po powrocie do karty odśwież listę (cache Next.js mógł zostawić starą) — bez
  // szkieletu ładowania, który odmontowałby karty razem z otwartym oknem oględzin.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void load(true);
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [load]);

  const addButton = (
    <Link href="/crm/properties/new" className={buttonClass("primary")}>
      <Plus size={16} strokeWidth={1.75} aria-hidden />
      Dodaj ofertę
    </Link>
  );

  const emptyTitle = hasActiveFilters ? "Brak wyników" : "Brak ofert";
  const emptyDescription = hasActiveFilters
    ? "Żadna oferta nie pasuje do wybranych filtrów."
    : "Dodaj pierwszą nieruchomość.";

  return (
    <section className="space-y-6">
      <CrmPageHeader
        title="Nieruchomości"
        description="Oferty biura. Domyślnie widzisz swoje, resztę możesz przeglądać."
        icon={Building2}
        actions={
          <>
            <SegmentedControl
              ariaLabel="Widok listy ofert"
              value={view}
              onChange={setView}
              options={VIEW_OPTIONS}
            />
            {addButton}
          </>
        }
      />

      <FilterBar
        resultCount={loading ? undefined : rows.length}
        hasActiveFilters={hasActiveFilters}
        onReset={resetFilters}
      >
        <SearchField
          value={q}
          onChange={setQ}
          placeholder="Tytuł, miasto, ulica…"
        />
        <FilterSelect
          label="Typ"
          value={propertyType}
          onChange={setPropertyType}
          options={TYPE_OPTIONS}
        />
        <FilterSelect
          label="Transakcja"
          value={transactionType}
          onChange={setTransactionType}
          options={TRANSACTION_OPTIONS}
        />
        <FilterSelect
          label="Status"
          value={status}
          onChange={setStatus}
          options={STATUS_OPTIONS}
        />
        <label className="flex items-center gap-2 pb-2.5 text-xs text-foreground/70">
          <input
            type="checkbox"
            checked={mine}
            onChange={(e) => setMine(e.target.checked)}
            className={checkboxClass}
          />
          Tylko moje oferty
        </label>
        <label className="flex items-center gap-2 pb-2.5 text-xs text-foreground/70">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className={checkboxClass}
          />
          Pokaż archiwum
        </label>
        {isAdmin ? (
          <label className="flex items-center gap-2 pb-2.5 text-xs text-foreground/70">
            <input
              type="checkbox"
              checked={showDeleted}
              onChange={(e) => setShowDeleted(e.target.checked)}
              className={checkboxClass}
            />
            Usunięte (admin)
          </label>
        ) : null}
      </FilterBar>

      {view === "cards" ? (
        loading ? (
          <CardGridSkeleton />
        ) : rows.length === 0 ? (
          <EmptyState
            title={emptyTitle}
            description={emptyDescription}
            icon={Building2}
            action={hasActiveFilters ? undefined : addButton}
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {rows.map((property) => (
              <PropertyListCard key={property.id} property={property} />
            ))}
          </div>
        )
      ) : (
        <DataTable
          loading={loading}
          rows={rows}
          rowKey={(row) => row.id}
          emptyTitle={emptyTitle}
          emptyDescription={emptyDescription}
          emptyIcon={Building2}
          emptyAction={hasActiveFilters ? undefined : addButton}
          onRowClick={(row) => router.push(`/crm/properties/${row.id}`)}
          columns={[
            {
              key: "title",
              header: "Oferta",
              cell: (row) => (
                <div className="flex items-center gap-3">
                  <span
                    className={[
                      "relative inline-flex h-12 w-[4.5rem] shrink-0 overflow-hidden rounded-md border border-transparent",
                      hotOfferFrameClass(row.is_hot),
                    ].join(" ")}
                  >
                    {row.main_image_url ? (
                      <Photo
                        src={row.main_image_url}
                        srcSet={row.main_image_srcset || undefined}
                        sizes="72px"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center bg-primary/8 text-foreground/30">
                        <Building2 size={18} strokeWidth={1.5} aria-hidden />
                      </span>
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 font-medium text-foreground">
                      {row.is_hot ? <HotOfferIcon /> : null}
                      <span className="truncate">{row.title}</span>
                      {row.deleted_at ? (
                        <Badge tone="danger">Usunięta</Badge>
                      ) : null}
                    </p>
                    {row.location?.city ? (
                      <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-foreground/55">
                        <MapPin
                          size={12}
                          strokeWidth={1.75}
                          aria-hidden
                          className="text-foreground/35"
                        />
                        {row.location.city}
                        {row.location.district
                          ? `, ${row.location.district}`
                          : ""}
                      </p>
                    ) : null}
                  </div>
                </div>
              ),
            },
            {
              key: "type",
              header: "Rodzaj",
              cell: (row) => (
                <div className="flex flex-wrap gap-1.5">
                  <Badge>
                    {PROPERTY_TYPE_LABELS[row.property_type as PropertyType] ??
                      row.property_type}
                  </Badge>
                  <Badge tone="accent">
                    {TRANSACTION_LABELS[
                      row.transaction_type as TransactionType
                    ] ?? row.transaction_type}
                  </Badge>
                </div>
              ),
            },
            {
              key: "area",
              header: "Parametry",
              cell: (row) => (
                <span className="tabular-nums text-foreground/70">
                  {row.area} m²{row.rooms ? ` · ${row.rooms} pok.` : ""}
                </span>
              ),
            },
            {
              key: "status",
              header: "Status",
              cell: (row) => (
                <PropertyStatusBadge status={row.status} />
              ),
            },
            {
              key: "price",
              header: "Cena",
              className: "text-right",
              cell: (row) => (
                <span className="font-semibold tabular-nums text-primary">
                  {formatPrice(row.price, row.currency)}
                </span>
              ),
            },
          ]}
        />
      )}
    </section>
  );
}
