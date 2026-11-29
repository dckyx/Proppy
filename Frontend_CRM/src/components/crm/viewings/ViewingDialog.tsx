/**
 * Okno umawiania / edycji oględzin. Zapis tworzy też termin w kalendarzu agenta
 * (synchronizacja po stronie API), więc oględziny od razu widać w „Kalendarzu”.
 *
 * Ofertę lub klienta można z góry ustalić (karta oferty, profil klienta) —
 * wtedy pole jest tylko do odczytu.
 */
"use client";

import { useState } from "react";
import { notifyAppointmentClient } from "@/lib/crm/appointments";
import {
  CalendarCheck,
  Loader2,
  Trash2,
  UserPlus,
} from "@/components/crm/icons";
import {
  ClientPicker,
  type SelectedClient,
} from "@/components/crm/clients/ClientSearchInput";
import { PropertyPicker } from "@/components/crm/properties/PropertyPicker";
import {
  FormField,
  Modal,
  buttonClass,
  inputClass,
  useToast,
  useConfirm,
} from "@/components/crm/ui";
import { createClient } from "@/lib/crm/clients";
import {
  fromLocalInputValue,
  toLocalInputValue,
  VIEWING_STATUS_LABELS,
} from "@/lib/crm/pipeline-labels";
import {
  createViewing,
  deleteViewing,
  updateViewing,
  type CrmViewing,
} from "@/lib/crm/viewings";
import type { ViewingStatus } from "@/types/crm";

const DURATIONS = [
  { minutes: 30, label: "30 min" },
  { minutes: 45, label: "45 min" },
  { minutes: 60, label: "1 godz." },
  { minutes: 90, label: "1,5 godz." },
  { minutes: 120, label: "2 godz." },
];

type ViewingDialogProps = {
  /** Edytowane oględziny; brak = nowe. */
  viewing?: CrmViewing | null;
  propertyId?: number;
  clientId?: number;
  /** Proponowany termin nowych oględzin (np. kliknięta godzina w kalendarzu). */
  defaultStart?: Date;
  onClose: () => void;
  onSaved: (viewing: CrmViewing, created: boolean) => void;
  onDeleted?: (id: number) => void;
};

function nextFullHour() {
  const d = new Date();
  d.setHours(d.getHours() + 1, 0, 0, 0);
  return d;
}

function durationOf(v: CrmViewing | null | undefined) {
  if (!v?.end_time) return 60;
  const minutes = Math.round(
    (new Date(v.end_time).getTime() - new Date(v.viewing_date).getTime()) /
      60000,
  );
  return minutes > 0 ? minutes : 60;
}

export function ViewingDialog({
  viewing,
  propertyId,
  clientId,
  defaultStart,
  onClose,
  onSaved,
  onDeleted,
}: ViewingDialogProps) {
  const { success, error } = useToast();
  const confirm = useConfirm();
  const editing = Boolean(viewing);
  const [property, setProperty] = useState<number | null>(
    viewing?.property ?? propertyId ?? null,
  );
  const [client, setClient] = useState<number | null>(
    viewing?.client ?? clientId ?? null,
  );
  const [start, setStart] = useState(() =>
    toLocalInputValue(
      viewing?.viewing_date ?? (defaultStart ?? nextFullHour()).toISOString(),
    ),
  );
  const [duration, setDuration] = useState(() => durationOf(viewing));
  const [status, setStatus] = useState<ViewingStatus>(
    (viewing?.status as ViewingStatus) ?? "scheduled",
  );
  const [price, setPrice] = useState(
    viewing?.price_offered != null ? String(viewing.price_offered) : "",
  );
  const [feedback, setFeedback] = useState(viewing?.client_feedback ?? "");
  const [quickAdd, setQuickAdd] = useState(false);
  const [notifyClient, setNotifyClient] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{
    client?: string;
    property?: string;
    start?: string;
  }>({});

  const durationOptions = DURATIONS.some((d) => d.minutes === duration)
    ? DURATIONS
    : [...DURATIONS, { minutes: duration, label: `${duration} min` }];

  async function save() {
    const nextErrors = {
      client: client ? undefined : "Wybierz oglądającego.",
      property: property ? undefined : "Wybierz ofertę.",
      start: start ? undefined : "Podaj termin.",
    };
    setErrors(nextErrors);
    if (!client || !property || !start) return;

    setSaving(true);
    try {
      const body = {
        client,
        property,
        viewing_date: fromLocalInputValue(start),
        duration_minutes: duration,
        status,
        price_offered: price ? Number(price) : null,
        client_feedback: feedback,
      };
      const saved = viewing
        ? await updateViewing(viewing.id, body)
        : await createViewing(body);
      success(
        editing ? "Zapisano oględziny" : "Umówiono oględziny",
        "Termin jest w kalendarzu.",
      );
      if (notifyClient && saved.appointment) {
        try {
          await notifyAppointmentClient(saved.appointment);
          success("Wysłano", "Klient dostał e-mail z terminem oględzin.");
        } catch (e) {
          error(
            "Nie wysłano e-maila do klienta",
            e instanceof Error ? e.message : "Spróbuj ponownie.",
          );
        }
      }
      onSaved(saved, !editing);
    } catch (e) {
      error(
        "Nie zapisano",
        e instanceof Error ? e.message : "Spróbuj ponownie.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!viewing) return;
    const ok = await confirm({
      title: "Usunąć oględziny?",
      description: "Zniknie też termin z kalendarza.",
      confirmLabel: "Usuń",
      danger: true,
    });
    if (!ok) return;
    setSaving(true);
    try {
      await deleteViewing(viewing.id);
      success("Usunięto oględziny", "Termin usunięty z kalendarza.");
      onDeleted?.(viewing.id);
    } catch (e) {
      error(
        "Nie usunięto",
        e instanceof Error ? e.message : "Spróbuj ponownie.",
      );
      setSaving(false);
    }
  }

  return (
    <Modal
      title={editing ? "Oględziny" : "Nowy oglądający"}
      subtitle="Termin trafi automatycznie do kalendarza."
      onClose={onClose}
      footer={
        <>
          {editing && onDeleted ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => void remove()}
              className={`${buttonClass("ghost", "sm")} text-red-700`}
            >
              <Trash2 size={14} strokeWidth={1.75} aria-hidden />
              Usuń
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className={buttonClass("ghost")}
            >
              Anuluj
            </button>
            <button
              type="button"
              disabled={saving || quickAdd}
              onClick={() => void save()}
              className={buttonClass("primary")}
            >
              {saving ? (
                <Loader2
                  size={16}
                  strokeWidth={1.75}
                  className="animate-spin"
                  aria-hidden
                />
              ) : (
                <CalendarCheck size={16} strokeWidth={1.75} aria-hidden />
              )}
              {editing ? "Zapisz" : "Umów oględziny"}
            </button>
          </div>
        </>
      }
    >
      <PropertyPicker
        label="Oferta *"
        value={property}
        onChange={(id) => setProperty(id)}
        status={propertyId ? undefined : "active"}
        disabled={Boolean(propertyId)}
        clearable={!propertyId}
        error={errors.property}
        hint={propertyId ? undefined : "Podpowiedzi obejmują aktywne oferty."}
      />

      {quickAdd ? (
        <QuickClientForm
          onCancel={() => setQuickAdd(false)}
          onCreated={(c) => {
            setClient(c.id);
            setQuickAdd(false);
          }}
        />
      ) : (
        <ClientPicker
          label="Oglądający *"
          role={clientId ? undefined : "buyer"}
          placeholder="Wpisz imię lub nazwisko kupującego…"
          value={client}
          onChange={(id) => setClient(id)}
          disabled={Boolean(clientId)}
          clearable={!clientId}
          error={errors.client}
          footer={(close) => (
            <button
              type="button"
              onClick={() => {
                close();
                setQuickAdd(true);
              }}
              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs font-medium text-primary hover:bg-primary/5"
            >
              <UserPlus size={14} strokeWidth={1.75} aria-hidden />
              Nowa osoba (dodaj kupującego)
            </button>
          )}
        />
      )}

      <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
        <FormField label="Termin *" error={errors.start}>
          <input
            type="datetime-local"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            className={inputClass}
          />
        </FormField>
        <FormField label="Czas trwania">
          <select
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
            className={inputClass}
          >
            {durationOptions.map((d) => (
              <option key={d.minutes} value={d.minutes}>
                {d.label}
              </option>
            ))}
          </select>
        </FormField>
      </div>

      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={notifyClient}
          onChange={(e) => setNotifyClient(e.target.checked)}
          className="mt-0.5"
        />
        <span>
          Wyślij oglądającemu e-mail z terminem
          <span className="block text-[11px] text-foreground/50">
            Termin, opis oferty z linkiem i dane opiekuna. Osoba musi mieć
            wpisany adres e-mail.
          </span>
        </span>
      </label>

      {editing ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Status">
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ViewingStatus)}
                className={inputClass}
              >
                {(Object.keys(VIEWING_STATUS_LABELS) as ViewingStatus[]).map(
                  (s) => (
                    <option key={s} value={s}>
                      {VIEWING_STATUS_LABELS[s]}
                    </option>
                  ),
                )}
              </select>
            </FormField>
            <FormField label="Propozycja ceny (PLN)">
              <input
                type="number"
                min={0}
                step="1000"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className={inputClass}
              />
            </FormField>
          </div>
          <FormField label="Opinia klienta">
            <textarea
              rows={3}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              className={inputClass}
            />
          </FormField>
        </>
      ) : null}
    </Modal>
  );
}

function QuickClientForm({
  onCancel,
  onCreated,
}: {
  onCancel: () => void;
  onCreated: (client: SelectedClient) => void;
}) {
  const { success, error } = useToast();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);

  async function create() {
    if (!firstName.trim() || !lastName.trim()) {
      error("Uzupełnij dane", "Imię i nazwisko są wymagane.");
      return;
    }
    setSaving(true);
    try {
      const created = await createClient({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        is_buyer: true,
        is_seller: false,
        status: "lead",
        notes: "",
      });
      success(
        "Dodano kupującego",
        `${created.first_name} ${created.last_name}`,
      );
      onCreated(created);
    } catch (e) {
      error(
        "Nie dodano klienta",
        e instanceof Error ? e.message : "Spróbuj ponownie.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="animate-fade-in space-y-3 rounded-md border border-primary/15 bg-primary/[0.02] p-3">
      <p className="text-xs font-semibold text-primary">Nowy kupujący</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Imię *">
          <input
            autoFocus
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            className={inputClass}
          />
        </FormField>
        <FormField label="Nazwisko *">
          <input
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            className={inputClass}
          />
        </FormField>
        <FormField label="Telefon">
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className={inputClass}
          />
        </FormField>
        <FormField label="E-mail">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
          />
        </FormField>
      </div>
      <p className="text-xs text-foreground/50">
        Klient trafi do bazy jako lead kupujący. Umowę kupna dodasz w jego
        profilu.
      </p>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className={buttonClass("ghost", "sm")}
        >
          Wróć do wyszukiwania
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void create()}
          className={buttonClass("primary", "sm")}
        >
          {saving ? (
            <Loader2
              size={14}
              strokeWidth={1.75}
              className="animate-spin"
              aria-hidden
            />
          ) : null}
          Dodaj i wybierz
        </button>
      </div>
    </div>
  );
}
