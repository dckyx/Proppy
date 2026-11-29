"use client";

/**
 * Nowa oferta krok po kroku (jak w portalach): rodzaj nieruchomości, transakcja,
 * właściciel, tytuł, lokalizacja. Powstaje szkic; resztę (opis, cena, parametry,
 * zdjęcia) uzupełnia się na karcie oferty, a potem zmienia status na „Aktywna”.
 */

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Home,
  KeyRound,
  Layers,
  Loader2,
  ShoppingBag,
  Sprout,
  type LucideIcon,
} from "@/components/crm/icons";
import { OwnerPicker } from "@/components/crm/properties/OwnerPicker";
import {
  emptyLocationValue,
  locationToApiPayload,
  PropertyLocationEditor,
  type PropertyLocationValue,
} from "@/components/crm/properties/PropertyLocationEditor";
import { createProperty, type CrmPropertyDetail } from "@/lib/crm/properties";
import { CrmApiError } from "@/lib/crm/http";
import { FormField, inputClass, useToast } from "@/components/crm/ui";
import type { PropertyType, TransactionType } from "@/types";

const PROPERTY_TYPES: {
  value: PropertyType;
  label: string;
  hint: string;
  icon: LucideIcon;
}[] = [
  { value: "flat", label: "Mieszkanie", hint: "Lokale mieszkalne", icon: Building2 },
  { value: "house", label: "Dom", hint: "Domy i bliźniaki", icon: Home },
  { value: "plot", label: "Działka", hint: "Grunty i działki", icon: Layers },
];

const TRANSACTIONS: {
  value: TransactionType;
  label: string;
  hint: string;
  icon: LucideIcon;
}[] = [
  { value: "sale", label: "Sprzedaż", hint: "Na własność", icon: ShoppingBag },
  { value: "rent", label: "Wynajem", hint: "Najem lokalu lub domu", icon: KeyRound },
  { value: "lease", label: "Dzierżawa", hint: "Np. grunty rolne", icon: Sprout },
];

type PropertyCreateWizardProps = {
  /** Właściciel ustalony z góry (np. kreator nowego klienta) — wtedy bez wyboru właściciela. */
  ownerId?: number | null;
  /** Gdy podane — zamiast przejścia do edycji oferty wywołuje callback. */
  onCreated?: (property: CrmPropertyDetail) => void;
};

function ChoiceCard({
  selected,
  icon: Icon,
  label,
  hint,
  onClick,
}: {
  selected: boolean;
  icon: LucideIcon;
  label: string;
  hint: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={[
        "flex items-center gap-3 rounded-agency border px-4 py-3.5 text-left transition",
        selected
          ? "border-primary bg-primary text-background shadow-md"
          : "border-primary/15 bg-background hover:-translate-y-px hover:border-primary/40 hover:shadow-sm",
      ].join(" ")}
    >
      <span
        className={[
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
          selected ? "bg-background/15" : "bg-primary/8 text-primary",
        ].join(" ")}
      >
        <Icon size={18} strokeWidth={1.9} aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{label}</span>
        <span
          className={[
            "block text-xs",
            selected ? "text-background/75" : "text-foreground/50",
          ].join(" ")}
        >
          {hint}
        </span>
      </span>
    </button>
  );
}

type StepId = "type" | "transaction" | "owner" | "title" | "location";

const STEP_LABELS: Record<StepId, string> = {
  type: "Nieruchomość",
  transaction: "Transakcja",
  owner: "Właściciel",
  title: "Tytuł",
  location: "Lokalizacja",
};

export function PropertyCreateWizard({
  ownerId,
  onCreated,
}: PropertyCreateWizardProps = {}) {
  const router = useRouter();
  const { success, error } = useToast();
  const [propertyType, setPropertyType] = useState<PropertyType | null>(null);
  const [transaction, setTransaction] = useState<TransactionType>("sale");
  const [owner, setOwner] = useState<number | null>(ownerId ?? null);
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState<PropertyLocationValue>(() =>
    emptyLocationValue(),
  );
  const [submitting, setSubmitting] = useState(false);
  const [step, setStep] = useState(0);

  // Właściciel ustalony z góry (kreator klienta) = krok właściciela pomijamy.
  const steps = useMemo<StepId[]>(
    () =>
      ownerId
        ? ["type", "transaction", "title", "location"]
        : ["type", "transaction", "owner", "title", "location"],
    [ownerId],
  );
  const current = steps[step];
  const isLast = step === steps.length - 1;

  const canNext = useMemo(() => {
    switch (current) {
      case "type":
        return propertyType !== null;
      case "title":
        return title.trim().length >= 3;
      case "location":
        return (
          location.city.trim().length > 0 &&
          location.lat != null &&
          location.lng != null
        );
      default:
        return true; // transakcja ma wartość domyślną, właściciel jest opcjonalny
    }
  }, [current, propertyType, title, location]);

  async function submit() {
    if (!propertyType || !canNext) return;
    setSubmitting(true);
    try {
      const body: Record<string, unknown> = {
        property_type: propertyType,
        transaction_type: transaction,
        status: "draft",
        title: title.trim(),
        location: locationToApiPayload(location),
      };
      if (owner) body.owner = owner;

      const created = await createProperty(body);
      success(
        "Szkic oferty utworzony",
        "Uzupełnij ofertę, a potem ustaw status „Aktywna”.",
      );
      if (onCreated) onCreated(created);
      else router.push(`/crm/properties/${created.id}`);
    } catch (e) {
      error(
        "Błąd zapisu",
        e instanceof CrmApiError || e instanceof Error
          ? e.message
          : "Nie udało się zapisać.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <ol className="flex flex-wrap gap-2">
        {steps.map((id, i) => (
          <li
            key={id}
            className={[
              "rounded-md px-2.5 py-1 text-xs font-medium",
              i === step
                ? "bg-primary text-background"
                : i < step
                  ? "bg-primary/10 text-primary"
                  : "bg-foreground/5 text-foreground/40",
            ].join(" ")}
          >
            {i + 1}. {STEP_LABELS[id]}
          </li>
        ))}
      </ol>

      <p className="rounded-agency border border-primary/10 bg-primary/[0.04] px-4 py-3 text-sm text-foreground/70">
        Podaj tylko podstawy. Opis, cenę, parametry i zdjęcia uzupełnisz po
        utworzeniu, w szkicu oferty.
      </p>

      <div className="min-h-[14rem] space-y-4">
        {current === "type" && (
          <>
            <h2 className="text-base font-semibold text-foreground">
              Jaką nieruchomość dodajesz?
            </h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {PROPERTY_TYPES.map((t) => (
                <ChoiceCard
                  key={t.value}
                  selected={propertyType === t.value}
                  icon={t.icon}
                  label={t.label}
                  hint={t.hint}
                  onClick={() => setPropertyType(t.value)}
                />
              ))}
            </div>
          </>
        )}

        {current === "transaction" && (
          <>
            <h2 className="text-base font-semibold text-foreground">
              Jaki jest rodzaj transakcji?
            </h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {TRANSACTIONS.map((t) => (
                <ChoiceCard
                  key={t.value}
                  selected={transaction === t.value}
                  icon={t.icon}
                  label={t.label}
                  hint={t.hint}
                  onClick={() => setTransaction(t.value)}
                />
              ))}
            </div>
          </>
        )}

        {current === "owner" && (
          <>
            <h2 className="text-base font-semibold text-foreground">
              Kto jest właścicielem oferty?
            </h2>
            <OwnerPicker
              value={owner}
              onChange={setOwner}
              disabled={submitting}
            />
          </>
        )}

        {current === "title" && (
          <>
            <h2 className="text-base font-semibold text-foreground">
              Jak nazwać ofertę?
            </h2>
            <FormField label="Tytuł oferty">
              <input
                value={title}
                autoFocus
                onChange={(e) => setTitle(e.target.value)}
                className={inputClass}
                placeholder="np. Mieszkanie 3 pokoje, Mokotów"
              />
            </FormField>
          </>
        )}

        {current === "location" && (
          <>
            <h2 className="text-base font-semibold text-foreground">
              Gdzie leży nieruchomość?
            </h2>
            <PropertyLocationEditor value={location} onChange={setLocation} />
          </>
        )}
      </div>

      <div className="flex flex-wrap justify-between gap-2 border-t border-primary/10 pt-4">
        <button
          type="button"
          disabled={step === 0 || submitting}
          onClick={() => setStep((n) => Math.max(0, n - 1))}
          className="inline-flex items-center gap-1.5 rounded-agency border border-primary/20 px-4 py-2 text-sm font-medium disabled:opacity-40"
        >
          <ChevronLeft size={16} strokeWidth={1.75} aria-hidden />
          Wstecz
        </button>
        {!isLast ? (
          <button
            type="button"
            disabled={!canNext}
            onClick={() => setStep((n) => n + 1)}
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
            {submitting ? "Tworzenie…" : "Utwórz szkic oferty"}
          </button>
        )}
      </div>
    </div>
  );
}
