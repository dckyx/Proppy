/**
 * Stan i operacje formularza edycji oferty: wczytanie, zapis, status, usunięcie i przywrócenie.
 */
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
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
  type FlatForm,
  type HouseForm,
  type PlotForm,
} from "@/components/crm/properties/PropertyTypeDetailsFields";
import {
  emptyLocationValue,
  locationToApiPayload,
  type PropertyLocationValue,
} from "@/components/crm/properties/PropertyLocationEditor";
import {} from "@/components/crm/icons";
import { useConfirm, useToast } from "@/components/crm/ui";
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
import { STATUS_LABELS } from "@/lib/crm/property-labels";
export type Currency = "PLN" | "EUR" | "USD";

export function usePropertyForm(propertyId: number) {
  const { success, error } = useToast();
  const confirm = useConfirm();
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
    if (
      !(await confirm({
        title: "Przenieść ofertę do usuniętych?",
        confirmLabel: "Przenieś",
        danger: true,
      }))
    )
      return;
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

  return {
    prop,
    setProp,
    loading,
    saving,
    dicts,
    title,
    setTitle,
    description,
    setDescription,
    price,
    setPrice,
    area,
    setArea,
    currency,
    setCurrency,
    keyNumber,
    setKeyNumber,
    showOwnerContact,
    setShowOwnerContact,
    ownerId,
    setOwnerId,
    location,
    setLocation,
    heating,
    setHeating,
    media,
    setMedia,
    security,
    setSecurity,
    features,
    setFeatures,
    flat,
    setFlat,
    house,
    setHouse,
    plot,
    setPlot,
    save,
    handleStatusChange,
    handleDelete,
    handleRestore,
  };
}
