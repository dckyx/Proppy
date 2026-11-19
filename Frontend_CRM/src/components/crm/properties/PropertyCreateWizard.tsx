"use client";

/** Kreator nowej oferty — kroki: typ, dane, szczegóły, lokalizacja. */

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "@/components/crm/icons";
import { OwnerPicker } from "@/components/crm/properties/OwnerPicker";
import { PropertyDescriptionEditor } from "@/components/crm/properties/PropertyDescriptionEditor";
import {
  emptyLocationValue,
  locationToApiPayload,
  PropertyLocationEditor,
  type PropertyLocationValue,
} from "@/components/crm/properties/PropertyLocationEditor";
import { createProperty, type CrmPropertyDetail } from "@/lib/crm/properties";
import { CrmApiError } from "@/lib/crm/http";
import {
  PROPERTY_TYPE_LABELS,
  TRANSACTION_LABELS,
} from "@/lib/crm/property-labels";
import { FormField, inputClass, useToast } from "@/components/crm/ui";
import type { PropertyType, TransactionType } from "@/types";
const STEPS = ["Typ", "Dane wspólne", "Szczegóły", "Lokalizacja"] as const;

type WizardState = {
  property_type: PropertyType | null;
  transaction_type: TransactionType;
  title: string;
  description: string;
  area: string;
  price: string;
  currency: "PLN" | "EUR" | "USD";
  owner_id: number | null;
  location: PropertyLocationValue;
  // mieszkanie
  rooms: string;
  floor: string;
  total_floors: string;
  market_type: "primary" | "secondary";
  finish: string;
  ownership: string;
  rent_admin: string;
  // dom
  plot_area: string;
  roof: string;
  building_type: string;
  floors: string;
  recreational: boolean;
  // działka
  plot_type: string;
  shape: string;
  road_access: string;
  has_mpzp: boolean;
  has_wz: boolean;
};

const initial: WizardState = {
  property_type: null,
  transaction_type: "sale",
  title: "",
  description: "",
  area: "",
  price: "",
  currency: "PLN",
  owner_id: null,
  location: emptyLocationValue(),
  rooms: "2",
  floor: "1",
  total_floors: "4",
  market_type: "secondary",
  finish: "good",
  ownership: "full_ownership",
  rent_admin: "0",
  plot_area: "",
  roof: "gable",
  building_type: "detached",
  floors: "2",
  recreational: false,
  plot_type: "building",
  shape: "irregular",
  road_access: "asphalt",
  has_mpzp: false,
  has_wz: false,
};

type PropertyCreateWizardProps = {
  /** Właściciel ustalony z góry (np. kreator nowego klienta) — wtedy bez wyboru właściciela. */
  ownerId?: number | null;
  /** Gdy podane — zamiast przejścia do edycji oferty wywołuje callback. */
  onCreated?: (property: CrmPropertyDetail) => void;
};

/** Tekst opisu bez znaczników HTML (edytor zwraca HTML, a walidujemy długość treści). */
function descriptionText(html: string) {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function PropertyCreateWizard({
  ownerId,
  onCreated,
}: PropertyCreateWizardProps = {}) {
  const router = useRouter();
  const { success, error } = useToast();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<WizardState>(() => ({
    ...initial,
    owner_id: ownerId ?? null,
  }));
  const [submitting, setSubmitting] = useState(false);

  const canNext = useMemo(() => {
    if (step === 0) return Boolean(form.property_type);
    if (step === 1) {
      return (
        form.title.trim().length >= 3 &&
        descriptionText(form.description).length >= 10 &&
        Number(form.area) > 0 &&
        Number(form.price) > 0
      );
    }
    if (step === 2) {
      if (form.property_type === "flat") return Number(form.rooms) > 0;
      if (form.property_type === "house") return Number(form.plot_area) > 0;
      return Boolean(form.plot_type);
    }
    return (
      form.location.city.trim().length > 0 &&
      form.location.lat != null &&
      form.location.lng != null
    );
  }, [step, form]);

  function patch(partial: Partial<WizardState>) {
    setForm((f) => ({ ...f, ...partial }));
  }

  async function submit() {
    if (
      !form.property_type ||
      form.location.lat == null ||
      form.location.lng == null
    )
      return;
    setSubmitting(true);
    try {
      const body: Record<string, unknown> = {
        property_type: form.property_type,
        transaction_type: form.transaction_type,
        status: "draft",
        title: form.title.trim(),
        description: form.description.trim(),
        area: Number(form.area),
        price: Number(form.price),
        currency: form.currency,
        location: locationToApiPayload(form.location),
      };
      if (form.owner_id) body.owner = form.owner_id;

      if (form.property_type === "flat") {
        body.flat = {
          rooms: Number(form.rooms),
          floor: Number(form.floor),
          total_floors: Number(form.total_floors),
          market_type: form.market_type,
          finish: form.finish,
          ownership: form.ownership,
          rent_admin: Number(form.rent_admin) || 0,
        };
      } else if (form.property_type === "house") {
        body.house = {
          plot_area: Number(form.plot_area),
          floors: Number(form.floors),
          roof: form.roof,
          building_type: form.building_type,
          finish: form.finish,
          recreational: form.recreational,
        };
      } else {
        body.plot = {
          plot_type: form.plot_type,
          shape: form.shape,
          road_access: form.road_access,
          mpzp: form.has_mpzp ? "tak" : null,
          wz: form.has_wz ? "tak" : null,
        };
      }

      const created = await createProperty(body);
      if (onCreated) {
        success("Oferta utworzona", created.title);
        onCreated(created);
      } else {
        success("Oferta utworzona", "Możesz uzupełnić galerię i słowniki.");
        router.push(`/crm/properties/${created.id}`);
      }
    } catch (e) {
      const msg =
        e instanceof CrmApiError
          ? e.message
          : e instanceof Error
            ? e.message
            : "Nie udało się zapisać.";
      error("Błąd zapisu", msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <ol className="flex flex-wrap gap-2">
        {STEPS.map((label, i) => (
          <li
            key={label}
            className={[
              "rounded-md px-2.5 py-1 text-xs font-medium",
              i === step
                ? "bg-primary text-background"
                : i < step
                  ? "bg-primary/10 text-primary"
                  : "bg-foreground/5 text-foreground/40",
            ].join(" ")}
          >
            {i + 1}. {label}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div className="grid gap-3 sm:grid-cols-3">
          {(Object.keys(PROPERTY_TYPE_LABELS) as PropertyType[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => patch({ property_type: t })}
              className={[
                "rounded-agency border px-4 py-6 text-left transition",
                form.property_type === t
                  ? "border-primary bg-primary text-background"
                  : "border-primary/15 hover:border-primary/40",
              ].join(" ")}
            >
              <span className="block text-base font-semibold">
                {PROPERTY_TYPE_LABELS[t]}
              </span>
              <span
                className={[
                  "mt-1 block text-xs",
                  form.property_type === t
                    ? "text-background/75"
                    : "text-foreground/45",
                ].join(" ")}
              >
                {t === "flat"
                  ? "Lokale mieszkalne"
                  : t === "house"
                    ? "Domy i bliźniaki"
                    : "Grunty i działki"}
              </span>
            </button>
          ))}
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          {ownerId ? null : (
            <OwnerPicker
              value={form.owner_id}
              onChange={(owner_id) => patch({ owner_id })}
              disabled={submitting}
            />
          )}
          <FormField label="Transakcja">
            <select
              value={form.transaction_type}
              onChange={(e) =>
                patch({
                  transaction_type: e.target.value as TransactionType,
                })
              }
              className={inputClass}
            >
              {(Object.keys(TRANSACTION_LABELS) as TransactionType[]).map(
                (t) => (
                  <option key={t} value={t}>
                    {TRANSACTION_LABELS[t]}
                  </option>
                ),
              )}
            </select>
          </FormField>
          <FormField label="Tytuł oferty">
            <input
              value={form.title}
              onChange={(e) => patch({ title: e.target.value })}
              className={inputClass}
              placeholder="np. Mieszkanie 3 pokoje, Mokotów"
            />
          </FormField>
          <div className="space-y-1">
            <span className="text-xs font-medium text-foreground/60">Opis</span>
            <PropertyDescriptionEditor
              value={form.description}
              onChange={(html) => patch({ description: html })}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Powierzchnia (m²)">
              <input
                type="number"
                min={1}
                step="0.1"
                value={form.area}
                onChange={(e) => patch({ area: e.target.value })}
                className={inputClass}
              />
            </FormField>
            <FormField label="Cena">
              <input
                type="number"
                min={1}
                value={form.price}
                onChange={(e) => patch({ price: e.target.value })}
                className={inputClass}
              />
            </FormField>
            <FormField label="Waluta">
              <select
                value={form.currency}
                onChange={(e) =>
                  patch({
                    currency: e.target.value as WizardState["currency"],
                  })
                }
                className={inputClass}
              >
                <option value="PLN">PLN</option>
                <option value="EUR">EUR</option>
                <option value="USD">USD</option>
              </select>
            </FormField>
          </div>
        </div>
      )}

      {step === 2 && form.property_type === "flat" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Pokoje">
            <input
              type="number"
              min={1}
              value={form.rooms}
              onChange={(e) => patch({ rooms: e.target.value })}
              className={inputClass}
            />
          </FormField>
          <FormField label="Piętro">
            <input
              type="number"
              value={form.floor}
              onChange={(e) => patch({ floor: e.target.value })}
              className={inputClass}
            />
          </FormField>
          <FormField label="Liczba pięter">
            <input
              type="number"
              min={1}
              value={form.total_floors}
              onChange={(e) => patch({ total_floors: e.target.value })}
              className={inputClass}
            />
          </FormField>
          <FormField label="Rynek">
            <select
              value={form.market_type}
              onChange={(e) =>
                patch({
                  market_type: e.target.value as "primary" | "secondary",
                })
              }
              className={inputClass}
            >
              <option value="secondary">Wtórny</option>
              <option value="primary">Pierwotny</option>
            </select>
          </FormField>
          <FormField label="Standard">
            <select
              value={form.finish}
              onChange={(e) => patch({ finish: e.target.value })}
              className={inputClass}
            >
              <option value="to_renovate">Do remontu</option>
              <option value="developer">Deweloperski</option>
              <option value="good">Dobry</option>
              <option value="high">Wysoki</option>
              <option value="luxury">Luksusowy</option>
            </select>
          </FormField>
          <FormField label="Forma własności">
            <select
              value={form.ownership}
              onChange={(e) => patch({ ownership: e.target.value })}
              className={inputClass}
            >
              <option value="full_ownership">Własność</option>
              <option value="cooperative">Spółdzielcze</option>
              <option value="share">Udział</option>
              <option value="other">Inne</option>
            </select>
          </FormField>
          <FormField label="Czynsz administracyjny">
            <input
              type="number"
              min={0}
              value={form.rent_admin}
              onChange={(e) => patch({ rent_admin: e.target.value })}
              className={inputClass}
            />
          </FormField>
        </div>
      )}

      {step === 2 && form.property_type === "house" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Powierzchnia działki (m²)">
            <input
              type="number"
              min={1}
              value={form.plot_area}
              onChange={(e) => patch({ plot_area: e.target.value })}
              className={inputClass}
            />
          </FormField>
          <FormField label="Kondygnacje">
            <input
              type="number"
              min={1}
              value={form.floors}
              onChange={(e) => patch({ floors: e.target.value })}
              className={inputClass}
            />
          </FormField>
          <FormField label="Dach">
            <input
              value={form.roof}
              onChange={(e) => patch({ roof: e.target.value })}
              className={inputClass}
            />
          </FormField>
          <FormField label="Typ budynku">
            <input
              value={form.building_type}
              onChange={(e) => patch({ building_type: e.target.value })}
              className={inputClass}
            />
          </FormField>
          <FormField label="Standard">
            <select
              value={form.finish}
              onChange={(e) => patch({ finish: e.target.value })}
              className={inputClass}
            >
              <option value="to_renovate">Do remontu</option>
              <option value="developer">Deweloperski</option>
              <option value="good">Dobry</option>
              <option value="high">Wysoki</option>
              <option value="luxury">Luksusowy</option>
            </select>
          </FormField>
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input
              type="checkbox"
              checked={form.recreational}
              onChange={(e) => patch({ recreational: e.target.checked })}
            />
            Dom rekreacyjny
          </label>
        </div>
      )}

      {step === 2 && form.property_type === "plot" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Typ działki">
            <input
              value={form.plot_type}
              onChange={(e) => patch({ plot_type: e.target.value })}
              className={inputClass}
            />
          </FormField>
          <FormField label="Kształt">
            <input
              value={form.shape}
              onChange={(e) => patch({ shape: e.target.value })}
              className={inputClass}
            />
          </FormField>
          <FormField label="Dojazd">
            <input
              value={form.road_access}
              onChange={(e) => patch({ road_access: e.target.value })}
              className={inputClass}
            />
          </FormField>
          <div className="flex flex-col gap-2 self-end pb-2 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.has_mpzp}
                onChange={(e) => patch({ has_mpzp: e.target.checked })}
              />
              MPZP
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.has_wz}
                onChange={(e) => patch({ has_wz: e.target.checked })}
              />
              Warunki zabudowy
            </label>
          </div>
        </div>
      )}

      {step === 3 && (
        <PropertyLocationEditor
          value={form.location}
          onChange={(location) => patch({ location })}
        />
      )}

      <div className="flex flex-wrap justify-between gap-2 border-t border-primary/10 pt-4">
        <button
          type="button"
          disabled={step === 0 || submitting}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          className="inline-flex items-center gap-1.5 rounded-agency border border-primary/20 px-4 py-2 text-sm font-medium disabled:opacity-40"
        >
          <ChevronLeft size={16} strokeWidth={1.75} aria-hidden />
          Wstecz
        </button>
        {step < STEPS.length - 1 ? (
          <button
            type="button"
            disabled={!canNext}
            onClick={() => setStep((s) => s + 1)}
            className="inline-flex items-center gap-1.5 rounded-agency bg-primary px-4 py-2 text-sm font-medium text-background disabled:opacity-40"
          >
            Dalej
            <ChevronRight size={16} strokeWidth={1.75} aria-hidden />
          </button>
        ) : (
          <button
            type="button"
            disabled={!canNext || submitting}
            onClick={() => void submit()}
            className="inline-flex items-center gap-1.5 rounded-agency bg-primary px-4 py-2 text-sm font-medium text-background disabled:opacity-40"
          >
            {submitting ? (
              <Loader2
                size={16}
                strokeWidth={1.75}
                className="animate-spin"
                aria-hidden
              />
            ) : (
              <Check size={16} strokeWidth={1.75} aria-hidden />
            )}
            {submitting ? "Zapisywanie…" : "Utwórz ofertę"}
          </button>
        )}
      </div>
    </div>
  );
}
