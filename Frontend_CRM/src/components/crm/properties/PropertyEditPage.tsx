"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import { Collapse } from "@/components/ui/Collapse";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DictionaryMultiselect } from "@/components/crm/properties/DictionaryMultiselect";
import { DocumentsManager } from "@/components/crm/properties/DocumentsManager";
import { GalleryManager } from "@/components/crm/properties/GalleryManager";
import { OwnerReadonlyCard } from "@/components/crm/properties/OwnerReadonlyCard";
import { PropertyContractsCard } from "@/components/crm/properties/PropertyContractsCard";
import { PropertyDescriptionEditor } from "@/components/crm/properties/PropertyDescriptionEditor";
import {
  defaultFlatForm,
  defaultHouseForm,
  defaultPlotForm,
  flatFromApi,
  flatToPayload,
  houseFromApi,
  houseToPayload,
  plotFromApi,
  plotToPayload,
  PropertyTypeDetailsFields,
  type FlatForm,
  type HouseForm,
  type PlotForm,
} from "@/components/crm/properties/PropertyTypeDetailsFields";
import {
  emptyLocationValue,
  locationToApiPayload,
  PropertyLocationEditor,
  type PropertyLocationValue,
} from "@/components/crm/properties/PropertyLocationEditor";
import {
  PropertyTabs,
  usePropertyTab,
  type PropertyTab,
} from "@/components/crm/properties/PropertyTabs";
import { PropertyStatusBadge } from "@/components/crm/properties/PropertyStatusBadge";
import { StatusWorkflow } from "@/components/crm/properties/StatusWorkflow";
import { ViewingsManager } from "@/components/crm/properties/ViewingsManager";
import { MarketCompare } from "@/components/crm/properties/MarketCompare";
import { ValuationPanel } from "@/components/crm/properties/ValuationPanel";
import { PortalExportsPanel } from "@/components/crm/properties/PortalExportsPanel";
import { HotOfferBadge } from "@/components/HotOfferMark";
import { CrmPageHeader } from "@/components/crm/CrmPageHeader";
import {
  Building2,
  ChevronDown,
  ExternalLink,
  List,
  Loader2,
  RotateCcw,
  Save,
  Trash2,
} from "@/components/crm/icons";
import {
  buttonClass,
  checkboxClass,
  FormField,
  inputClass,
  LoadingState,
  ProfileBand,
  SectionCard,
  useToast,
} from "@/components/crm/ui";
import {
  changePropertyStatus,
  getDictionary,
  getProperty,
  restoreProperty,
  softDeleteProperty,
  updateProperty,
  type CrmDictItem,
  type CrmPropertyDetail,
} from "@/lib/crm/properties";
import { CrmApiError } from "@/lib/crm/http";
import {
  formatPrice,
  PROPERTY_TYPE_LABELS,
  STATUS_LABELS,
  statusTone,
  TRANSACTION_LABELS,
} from "@/lib/crm/property-labels";
import { useAuth } from "@/components/crm/auth/AuthProvider";
import { PropertyReadOnlyView } from "@/components/crm/properties/PropertyReadOnlyView";
import type { PropertyType, TransactionType } from "@/types";

type Props = { propertyId: number };
type Currency = "PLN" | "EUR" | "USD";

/** Zakładki: domyślna „Oferta” (status, galeria, treść), potem reszta. */
const ALL_TABS: PropertyTab[] = [
  { id: "oferta", label: "Oferta" },
  { id: "relacje", label: "Właściciel i umowa" },
  { id: "dokumenty", label: "Dokumenty" },
  { id: "ogledziny", label: "Oględziny" },
  { id: "wycena", label: "Wycena" },
  { id: "portale", label: "Portale" },
];

export function PropertyEditPage({ propertyId }: Props) {
  const [rawTab, setTab] = usePropertyTab(ALL_TABS);
  // Panel statusu: domyślnie otwarty na „Ofercie”, schowany na innych zakładkach.
  // Ręczne otwarcie/zamknięcie dotyczy tylko bieżącej zakładki (po zmianie wraca domyślne).
  const [statusOverride, setStatusOverride] = useState<{
    tab: string;
    open: boolean;
  } | null>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const { isAdmin, user: me } = useAuth();
  const { success, error } = useToast();
  const router = useRouter();

  const [prop, setProp] = useState<CrmPropertyDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dicts, setDicts] = useState<{
    heating: CrmDictItem[];
    media: CrmDictItem[];
    security: CrmDictItem[];
    features: CrmDictItem[];
  }>({ heating: [], media: [], security: [], features: [] });

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [area, setArea] = useState("");
  const [currency, setCurrency] = useState<Currency>("PLN");
  const [keyNumber, setKeyNumber] = useState("");
  const [showOwnerContact, setShowOwnerContact] = useState(false);
  const [ownerId, setOwnerId] = useState<number | null>(null);
  const [location, setLocation] =
    useState<PropertyLocationValue>(emptyLocationValue());
  const [heating, setHeating] = useState<number[]>([]);
  const [media, setMedia] = useState<number[]>([]);
  const [security, setSecurity] = useState<number[]>([]);
  const [features, setFeatures] = useState<number[]>([]);

  const [flat, setFlat] = useState<FlatForm>(defaultFlatForm);
  const [house, setHouse] = useState<HouseForm>(defaultHouseForm);
  const [plot, setPlot] = useState<PlotForm>(defaultPlotForm);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const [p, h, m, s, f] = await Promise.all([
          getProperty(propertyId),
          getDictionary("heating"),
          getDictionary("media"),
          getDictionary("security"),
          getDictionary("features"),
        ]);
        if (cancelled) return;
        setProp(p);
        hydrate(p);
        setDicts({
          heating: h.results,
          media: m.results,
          security: s.results,
          features: f.results,
        });
      } catch (e) {
        if (!cancelled) {
          error(
            "Nie wczytano oferty",
            e instanceof Error ? e.message : "Błąd API",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propertyId]);

  function hydrate(p: CrmPropertyDetail) {
    setTitle(p.title);
    setDescription(p.description);
    setPrice(String(p.price));
    setArea(String(p.area));
    setCurrency((p.currency as Currency) || "PLN");
    setKeyNumber(p.key_number ?? "");
    setShowOwnerContact(Boolean(p.show_owner_contact));
    setOwnerId(p.owner?.id ?? null);

    const coords = p.location?.coordinates?.coordinates;
    setLocation({
      city: p.location?.city ?? "",
      district: p.location?.district ?? "",
      street: p.location?.street ?? "",
      building_number: p.location?.building_number ?? "",
      lat: coords ? coords[1] : null,
      lng: coords ? coords[0] : null,
      show_exact_location: Boolean(p.location?.show_exact_location),
      show_street: p.location?.show_street ?? true,
      show_building_number: Boolean(p.location?.show_building_number),
    });

    setHeating(p.heating.map((x) => x.id));
    setMedia(p.media.map((x) => x.id));
    setSecurity(p.security.map((x) => x.id));
    setFeatures(p.features.map((x) => x.id));

    setFlat(flatFromApi(p.flat));
    setHouse(houseFromApi(p.house));
    setPlot(plotFromApi(p.plot));
  }

  async function save() {
    if (!prop) return;
    setSaving(true);

    const nextTitle = title.trim();
    const nextDescription = description.trim();
    const nextPrice = Number(price);
    const nextArea = Number(area);
    const locationPayload = locationToApiPayload(location);

    setProp({
      ...prop,
      title: nextTitle,
      description: nextDescription,
      price: nextPrice,
      area: nextArea,
      currency,
      key_number: keyNumber,
      show_owner_contact: showOwnerContact,
      location: {
        city: locationPayload.city,
        district: locationPayload.district ?? undefined,
        street: locationPayload.street ?? undefined,
        building_number: locationPayload.building_number ?? undefined,
        coordinates: locationPayload.coordinates,
        show_exact_location: locationPayload.show_exact_location,
        show_street: locationPayload.show_street,
        show_building_number: locationPayload.show_building_number,
      },
      heating: dicts.heating.filter((d) => heating.includes(d.id)),
      media: dicts.media.filter((d) => media.includes(d.id)),
      security: dicts.security.filter((d) => security.includes(d.id)),
      features: dicts.features.filter((d) => features.includes(d.id)),
    });

    try {
      const body: Record<string, unknown> = {
        title: nextTitle,
        description: nextDescription,
        price: nextPrice,
        area: nextArea,
        currency,
        key_number: keyNumber.trim(),
        show_owner_contact: showOwnerContact,
        heating,
        media,
        security,
        features,
        location: locationPayload,
      };

      if (ownerId) body.owner = ownerId;

      if (prop.property_type === "flat") {
        body.flat = flatToPayload(flat);
      } else if (prop.property_type === "house") {
        body.house = houseToPayload(house);
      } else if (prop.property_type === "plot") {
        body.plot = plotToPayload(plot);
      }

      const updated = await updateProperty(propertyId, body);
      setProp(updated);
      hydrate(updated);
      success("Zapisano", "Oferta została zaktualizowana.");
      router.refresh();
    } catch (e) {
      try {
        const fresh = await getProperty(propertyId);
        setProp(fresh);
        hydrate(fresh);
      } catch {
        /* zostaw stan formularza jeśli dociągnięcie się nie powiedzie */
      }
      error(
        "Błąd zapisu",
        e instanceof CrmApiError ? e.message : "Nie udało się zapisać zmian.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(next: string) {
    try {
      const updated = await changePropertyStatus(propertyId, next);
      setProp(updated);
      success(
        "Zmieniono status",
        STATUS_LABELS[next as keyof typeof STATUS_LABELS] ?? next,
      );
    } catch (e) {
      error(
        "Status",
        e instanceof CrmApiError ? e.message : "Niedozwolona zmiana statusu.",
      );
    }
  }

  async function handleDelete() {
    if (!confirm("Przenieść ofertę do usuniętych?")) return;
    try {
      await softDeleteProperty(propertyId);
      success("Usunięto", "Oferta została oznaczona jako usunięta.");
      router.push("/crm/properties");
    } catch (e) {
      error("Błąd", e instanceof Error ? e.message : "Nie udało się usunąć.");
    }
  }

  async function handleRestore() {
    try {
      const updated = await restoreProperty(propertyId);
      setProp(updated);
      hydrate(updated);
      success("Przywrócono", "Oferta jest ponownie aktywna.");
    } catch (e) {
      error(
        "Błąd",
        e instanceof Error ? e.message : "Nie udało się przywrócić.",
      );
    }
  }

  if (loading || !prop) {
    return <LoadingState label="Ładowanie oferty…" />;
  }

  const propertyType = prop.property_type as PropertyType;
  const typeLabel = PROPERTY_TYPE_LABELS[propertyType] ?? prop.property_type;
  const txLabel =
    TRANSACTION_LABELS[prop.transaction_type as TransactionType] ??
    prop.transaction_type;
  const statusLabel =
    STATUS_LABELS[prop.status as keyof typeof STATUS_LABELS] ?? prop.status;
  const isSale = prop.transaction_type === "sale";
  // Cudze oferty agent może tylko przeglądać (backend też zwraca 403 przy zapisie).
  const readOnly = !isAdmin && prop.agent != null && prop.agent.id !== me?.id;
  const locked = saving || Boolean(prop.deleted_at);

  // Cudza oferta: osobny widok tylko do odczytu zamiast formularza edycji.
  if (readOnly) return <PropertyReadOnlyView prop={prop} />;
  const priceNumber = Number(price);
  const areaNumber = Number(area);
  const pricePerSqm =
    priceNumber > 0 && areaNumber > 0
      ? Math.round(priceNumber / areaNumber)
      : null;

  // Wycena opiera się na transakcjach sprzedaży (RCN), więc tylko dla ofert sprzedaży.
  const tabs = ALL_TABS.filter((t) => t.id !== "wycena" || isSale);
  const active = tabs.some((t) => t.id === rawTab) ? rawTab : tabs[0].id;
  // Braki blokujące wyjście ze szkicu (te same, co sprawdza backend).
  const missingForActivation = [
    !(prop.description ?? "").replace(/<[^>]*>/g, "").trim() && "opis",
    !(Number(prop.area) > 0) && "powierzchnia",
    !(Number(prop.price) > 0) && "cena",
    !prop.location?.city?.trim() && "miasto",
  ].filter((m): m is string => Boolean(m));
  const statusOpen =
    statusOverride?.tab === active ? statusOverride.open : active === "oferta";

  function toggleStatus() {
    const next = !statusOpen;
    setStatusOverride({ tab: active, open: next });
    if (!next) return;
    // Przewinięta strona: panel jest nad ekranem, więc wracamy do niego.
    requestAnimationFrame(() => {
      const el = drawerRef.current;
      if (el && el.getBoundingClientRect().top < 80) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });
  }

  return (
    <section className="space-y-8 pb-12">
      <CrmPageHeader
        title={prop.title}
        description={`${typeLabel} · ${txLabel} · ${formatPrice(prop.price, prop.currency)}`}
        icon={Building2}
        actions={
          <>
            {prop.is_hot ? <HotOfferBadge /> : null}
            {prop.slug ? (
              <Link
                href={`/site/oferty/${prop.slug}`}
                target="_blank"
                className={buttonClass("secondary")}
              >
                <ExternalLink size={15} strokeWidth={1.75} aria-hidden />
                Podgląd WWW
              </Link>
            ) : null}
            <Link href="/crm/properties" className={buttonClass("secondary")}>
              <List size={15} strokeWidth={1.75} aria-hidden />
              Lista ofert
            </Link>
            {prop.deleted_at && isAdmin ? (
              <button
                type="button"
                onClick={() => void handleRestore()}
                className={buttonClass("primary")}
              >
                <RotateCcw size={15} strokeWidth={1.75} aria-hidden />
                Przywróć
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleDelete()}
                className={buttonClass("danger")}
              >
                <Trash2 size={15} strokeWidth={1.75} aria-hidden />
                Usuń
              </button>
            )}
            <button
              type="button"
              disabled={locked}
              onClick={() => void save()}
              className={buttonClass("primary")}
            >
              {saving ? (
                <Loader2
                  size={15}
                  strokeWidth={1.75}
                  className="animate-spin"
                  aria-hidden
                />
              ) : (
                <Save size={15} strokeWidth={1.75} aria-hidden />
              )}
              {saving ? "Zapisywanie…" : "Zapisz zmiany"}
            </button>
          </>
        }
      />
      {prop.deleted_at ? (
        <div className="rounded-agency border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Ta oferta jest oznaczona jako usunięta. Edycja pól jest zablokowana do
          czasu przywrócenia.
        </div>
      ) : null}

      <PropertyTabs
        tabs={tabs}
        active={active}
        onChange={setTab}
        attached={statusOpen}
        trailing={
          <button
            type="button"
            onClick={toggleStatus}
            aria-expanded={statusOpen}
            aria-controls="status-drawer"
            aria-label="Pokaż lub ukryj panel statusu oferty"
            title="Status oferty: kliknij, aby zmienić"
            className="inline-flex shrink-0 items-center gap-1 rounded-full py-0.5 pl-0.5 pr-2 text-foreground/55 transition hover:bg-primary/8"
          >
            <PropertyStatusBadge status={prop.status} />
            <ChevronDown
              size={15}
              strokeWidth={2}
              aria-hidden
              className={[
                "transition-transform duration-300 motion-reduce:transition-none",
                statusOpen ? "rotate-180" : "",
              ].join(" ")}
            />
          </button>
        }
      />

      {/* Panel statusu wysuwa się spod belki na jej szerokość; zwija się z animacją. */}
      <div ref={drawerRef} id="status-drawer" className="scroll-mt-24">
        <AnimatePresence initial={false}>
          {statusOpen ? (
            <Collapse key="status">
              <StatusWorkflow
                attached
                status={prop.status}
                allowed={prop.allowed_transitions}
                busy={saving}
                title={prop.title}
                finalStatus={isSale ? "sold" : "rented"}
                missing={missingForActivation}
                onChange={(s) => void handleStatusChange(s)}
              />
            </Collapse>
          ) : null}
        </AnimatePresence>
      </div>

      {/* Widok domyślny: galeria zdjęć i treść oferty (status wisi pod belką zakładek). */}
      <div
        role="tabpanel"
        id="panel-oferta"
        hidden={active !== "oferta"}
        className="space-y-8"
      >
        <ProfileBand
          id="media"
          title="Galeria zdjęć"
          subtitle="Zdjęcia widoczne na stronie biura. Pierwsze jest zdjęciem głównym."
        >
          <GalleryManager
            propertyId={propertyId}
            items={prop.gallery}
            onChange={(gallery) => setProp({ ...prop, gallery })}
          />
        </ProfileBand>

      <ProfileBand
        id="oferta"
        title="Treść oferty"
        subtitle="Tytuł, cena, opis, parametry techniczne, lokalizacja i wyposażenie."
      >
        <div className="layout-golden">
          <div className="space-y-6">
            <SectionCard
              title="Podstawowe informacje"
              subtitle="Tytuł, warunki finansowe i powierzchnia."
            >
              <div className="space-y-4">
                <FormField label="Tytuł ogłoszenia">
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    disabled={locked}
                    className={inputClass}
                  />
                </FormField>

                <div className="grid gap-3.5 sm:grid-cols-3">
                  <FormField label="Cena">
                    <input
                      type="number"
                      min={0}
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      disabled={locked}
                      className={inputClass}
                    />
                  </FormField>

                  <FormField label="Waluta">
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value as Currency)}
                      disabled={locked}
                      className={inputClass}
                    >
                      <option value="PLN">PLN</option>
                      <option value="EUR">EUR</option>
                      <option value="USD">USD</option>
                    </select>
                  </FormField>

                  <FormField label="Powierzchnia (m²)">
                    <input
                      type="number"
                      min={0}
                      step="0.1"
                      value={area}
                      onChange={(e) => setArea(e.target.value)}
                      disabled={locked}
                      className={inputClass}
                    />
                  </FormField>
                </div>

                {pricePerSqm ? (
                  <p className="text-xs text-foreground/50">
                    Cena za m²:{" "}
                    <strong className="font-semibold text-foreground/75">
                      {pricePerSqm.toLocaleString("pl-PL")} {currency}/m²
                    </strong>
                  </p>
                ) : null}
              </div>
            </SectionCard>

            <SectionCard
              title="Opis ogłoszenia"
              subtitle="Tekst widoczny na stronie biura i w eksportach."
            >
              <PropertyDescriptionEditor
                value={description}
                onChange={setDescription}
                disabled={locked}
              />
            </SectionCard>

            <SectionCard
              title={`Parametry: ${typeLabel.toLowerCase()}`}
              subtitle="Szczegóły zależne od rodzaju nieruchomości."
            >
              <PropertyTypeDetailsFields
                propertyType={propertyType}
                isSale={isSale}
                disabled={locked}
                flat={flat}
                house={house}
                plot={plot}
                onFlatChange={setFlat}
                onHouseChange={setHouse}
                onPlotChange={setPlot}
              />
            </SectionCard>

            <SectionCard
              title="Wyposażenie i udogodnienia"
              subtitle="Ogrzewanie, media i inne cechy używane w filtrach i dopasowaniach."
            >
              <div className="space-y-5">
                <DictionaryMultiselect
                  label="Ogrzewanie"
                  options={dicts.heating}
                  value={heating}
                  onChange={setHeating}
                  disabled={locked}
                />
                <DictionaryMultiselect
                  label="Media"
                  options={dicts.media}
                  value={media}
                  onChange={setMedia}
                  disabled={locked}
                />
                <DictionaryMultiselect
                  label="Zabezpieczenia"
                  options={dicts.security}
                  value={security}
                  onChange={setSecurity}
                  disabled={locked}
                />
                <DictionaryMultiselect
                  label="Udogodnienia"
                  options={dicts.features}
                  value={features}
                  onChange={setFeatures}
                  disabled={locked}
                />
              </div>
            </SectionCard>

            <SectionCard
              title="Lokalizacja"
              subtitle="Adres, pinezka na mapie i to, jak dokładnie adres widzą klienci."
            >
              <PropertyLocationEditor value={location} onChange={setLocation} />
            </SectionCard>
          </div>

          <aside className="space-y-6 lg:sticky lg:top-28 lg:self-start">
            <SectionCard
              title="Szybkie podsumowanie"
              subtitle="Zmiany zapisujesz przyciskiem u góry strony."
            >
              <dl className="space-y-3 text-sm">
                <div>
                  <dt className="text-xs text-foreground/45">Cena</dt>
                  <dd className="font-semibold tabular-nums text-primary">
                    {price
                      ? `${Number(price).toLocaleString("pl-PL")} ${currency}`
                      : "-"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-foreground/45">Powierzchnia</dt>
                  <dd className="font-medium tabular-nums text-foreground">
                    {area ? `${area} m²` : "-"}
                    {pricePerSqm
                      ? ` · ${pricePerSqm.toLocaleString("pl-PL")} ${currency}/m²`
                      : ""}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-foreground/45">Lokalizacja</dt>
                  <dd className="font-medium text-foreground">
                    {[location.city, location.district]
                      .filter(Boolean)
                      .join(", ") || "-"}
                  </dd>
                </div>
              </dl>
              <button
                type="button"
                disabled={locked}
                onClick={() => void save()}
                className={`${buttonClass("primary")} mt-4 w-full justify-center`}
              >
                {saving ? (
                  <Loader2
                    size={15}
                    strokeWidth={1.75}
                    className="animate-spin"
                    aria-hidden
                  />
                ) : (
                  <Save size={15} strokeWidth={1.75} aria-hidden />
                )}
                {saving ? "Zapisywanie…" : "Zapisz treść oferty"}
              </button>
            </SectionCard>
          </aside>
        </div>
      </ProfileBand>
      </div>

      {/* Dokumenty oferty (publiczne i wewnętrzne). */}
      <div role="tabpanel" id="panel-dokumenty" hidden={active !== "dokumenty"}>
        <div className="max-w-3xl">
          <DocumentsManager
            propertyId={propertyId}
            items={prop.documents}
            onChange={(documents) => setProp({ ...prop, documents })}
          />
        </div>
      </div>

      {/* Właściciel, umowa pośrednictwa i dane wewnętrzne biura. */}
      <div role="tabpanel" id="panel-relacje" hidden={active !== "relacje"}>
      <ProfileBand
        id="relacje"
        title="Właściciel i umowa"
        subtitle="Właściciel oferty, umowa pośrednictwa i dane wewnętrzne biura."
      >
        <div className="layout-golden">
          <div className="space-y-6">
            <OwnerReadonlyCard
              owner={prop.owner}
              disabled={locked}
              onChange={(next) => {
                setOwnerId(next.id);
                setProp({ ...prop, owner: next });
              }}
            />
            {prop.owner ? (
              <PropertyContractsCard
                key={prop.owner.id}
                propertyId={propertyId}
                propertyTitle={prop.title}
                ownerId={prop.owner.id}
              />
            ) : null}
          </div>

          <aside className="space-y-6 lg:sticky lg:top-28 lg:self-start">
            <SectionCard
              title="Informacje biurowe"
              subtitle="Przypisanie oferty i dane widoczne tylko w CRM."
            >
              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-foreground/45">Rodzaj</dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {typeLabel} · {txLabel}
                  </dd>
                </div>
                <div>
                  <dt className="text-foreground/45">Status</dt>
                  <dd className="mt-0.5">
                    <span
                      className={`inline-flex rounded px-2 py-0.5 font-medium ${statusTone(prop.status)}`}
                    >
                      {statusLabel}
                    </span>
                  </dd>
                </div>
                <div className="col-span-2 border-t border-primary/8 pt-3">
                  <dt className="text-foreground/45">Opiekun oferty</dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {prop.agent
                      ? `${prop.agent.first_name} ${prop.agent.last_name}`.trim()
                      : "Nieprzypisany"}
                  </dd>
                  {prop.agent?.email ? (
                    <dd className="text-foreground/50">{prop.agent.email}</dd>
                  ) : null}
                </div>
              </dl>

              <div className="mt-4 space-y-3 border-t border-primary/8 pt-4">
                <FormField label="Numer klucza w biurze">
                  <input
                    value={keyNumber}
                    onChange={(e) => setKeyNumber(e.target.value)}
                    disabled={locked}
                    placeholder="np. K-12"
                    className={inputClass}
                  />
                </FormField>

                <label className="flex items-start gap-2.5 text-xs text-foreground/75">
                  <input
                    type="checkbox"
                    checked={showOwnerContact}
                    onChange={(e) => setShowOwnerContact(e.target.checked)}
                    disabled={locked}
                    className={`mt-0.5 ${checkboxClass}`}
                  />
                  <span>
                    Udostępnij dane kontaktowe właściciela na publicznej karcie
                    oferty
                  </span>
                </label>
              </div>
            </SectionCard>
          </aside>
        </div>
      </ProfileBand>
      </div>

      {/* 4–6. Sekcje już mają własne karty — kotwica bez podwójnego nagłówka. */}
      <div role="tabpanel" id="panel-ogledziny" hidden={active !== "ogledziny"}>
        <ViewingsManager propertyId={propertyId} />
      </div>

      {/* Wycena rynkowa opiera się na transakcjach sprzedaży (RCN), więc tylko dla ofert sprzedaży. */}
      {isSale ? (
        <div role="tabpanel" id="panel-wycena" hidden={active !== "wycena"}>
          <ValuationPanel propertyId={propertyId} />
        </div>
      ) : null}
      {isSale && prop.property_type === "flat" && currency === "PLN" ? (
        <div className="max-w-2xl" hidden={active !== "wycena"}>
          <MarketCompare
            city={location.city}
            price={Number(price) || 0}
            area={Number(area) || 0}
          />
        </div>
      ) : null}

      <div
        role="tabpanel"
        id="panel-portale"
        hidden={active !== "portale"}
        className="max-w-2xl"
      >
        <PortalExportsPanel propertyId={propertyId} />
      </div>
    </section>
  );
}
