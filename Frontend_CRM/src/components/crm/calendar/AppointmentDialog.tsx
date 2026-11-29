/**
 * Okno spotkania w kalendarzu. Wymagane pola zależą od rodzaju spotkania:
 *  - oględziny: klient + nieruchomość,
 *  - spotkanie: klient, osoba spoza bazy i/lub inni agenci,
 *  - telefon: klient albo osoba spoza bazy (z linkiem do ogłoszenia),
 *  - pozyskowe: adres, link do oferty, dane kontaktowe,
 *  - inne: dowolne wydarzenie.
 * Opis jest dostępny dla każdego rodzaju.
 */
"use client";

import { useEffect, useMemo, useState, type ComponentType } from "react";
import Link from "next/link";
import { ClientPicker } from "@/components/crm/clients/ClientSearchInput";
import { useCurrentUser } from "@/components/crm/auth/AuthProvider";
import {
  Building2,
  CalendarCheck,
  Check,
  Clock,
  Eye,
  Loader2,
  Phone,
  Trash2,
  Users,
} from "@/components/crm/icons";
import { PropertyPicker } from "@/components/crm/properties/PropertyPicker";
import { labelTextClass } from "@/components/crm/ui/form";
import {
  buttonClass,
  FormField,
  inputClass,
  Modal,
  useToast,
  useConfirm,
} from "@/components/crm/ui";
import {
  createAppointment,
  deleteAppointment,
  notifyAppointmentClient,
  updateAppointment,
  type CrmAppointment,
} from "@/lib/crm/appointments";
import {
  APPOINTMENT_STATUS_LABELS,
  formatDateTime,
  fromLocalInputValue,
  toLocalInputValue,
} from "@/lib/crm/pipeline-labels";
import { listTeamUsers, type TeamUser } from "@/lib/crm/users";
import type { AppointmentStatus, MeetingType } from "@/types/crm";

type IconType = ComponentType<{
  size?: number;
  strokeWidth?: number;
  className?: string;
  "aria-hidden"?: boolean;
}>;

type TypeMeta = {
  label: string;
  hint: string;
  icon: IconType;
  /** Które sekcje formularza pokazać dla tego rodzaju. */
  contact: boolean;
  agents: boolean;
  property: false | "required" | "optional";
  link: boolean;
  /** Etykieta pola adresu; brak = bez adresu. */
  address?: string;
};

const TYPES: Record<MeetingType, TypeMeta> = {
  viewing: {
    label: "Oględziny",
    hint: "Klient i nieruchomość",
    icon: Eye,
    contact: false,
    agents: false,
    property: "required",
    link: false,
  },
  meeting: {
    label: "Spotkanie",
    hint: "Klient, ktoś z zewnątrz lub inni agenci",
    icon: Users,
    contact: true,
    agents: true,
    property: "optional",
    link: false,
    address: "Miejsce",
  },
  call: {
    label: "Telefon",
    hint: "Klient albo ktoś spoza bazy",
    icon: Phone,
    contact: true,
    agents: false,
    property: false,
    link: true,
  },
  acquisition: {
    label: "Pozyskowe",
    hint: "Nieruchomość do wzięcia w ofertę",
    icon: Building2,
    contact: true,
    agents: false,
    property: false,
    link: true,
    address: "Adres nieruchomości",
  },
  other: {
    label: "Inne",
    hint: "Dowolne wydarzenie",
    icon: Clock,
    contact: true,
    agents: false,
    property: false,
    link: false,
  },
};

const TYPE_ORDER: MeetingType[] = [
  "viewing",
  "meeting",
  "call",
  "acquisition",
  "other",
];

const DURATIONS = [
  { minutes: 30, label: "30 min" },
  { minutes: 60, label: "1 godz." },
  { minutes: 90, label: "1,5 godz." },
  { minutes: 120, label: "2 godz." },
];

function minutesBetween(start: string, end: string): number | null {
  if (!start || !end) return null;
  const diff = (new Date(end).getTime() - new Date(start).getTime()) / 60000;
  return Number.isFinite(diff) ? diff : null;
}

function addMinutes(local: string, minutes: number): string {
  const d = new Date(local);
  d.setMinutes(d.getMinutes() + minutes);
  return toLocalInputValue(d.toISOString());
}

export function AppointmentDialog({
  appointment,
  defaultStart,
  onClose,
  onSaved,
  onDeleted,
  onAddToCalendar,
}: {
  appointment: CrmAppointment | null;
  defaultStart: Date;
  onClose: () => void;
  onSaved: (appointment: CrmAppointment, created: boolean) => void;
  onDeleted: (id: number) => void;
  onAddToCalendar: (appointment: CrmAppointment) => void;
}) {
  const { success, error } = useToast();
  const confirm = useConfirm();
  const { user } = useCurrentUser();
  const editing = appointment !== null;
  // Zaproszony agent może spotkanie oglądać i dodać do kalendarza, ale nie zmieniać.
  const readOnly = editing && appointment.agent !== user?.id;

  const [type, setType] = useState<MeetingType>(
    (appointment?.meeting_type as MeetingType) || "viewing",
  );
  const [status, setStatus] = useState<AppointmentStatus>(
    (appointment?.status as AppointmentStatus) || "scheduled",
  );
  const [start, setStart] = useState(() =>
    toLocalInputValue((appointment?.start_time ?? defaultStart.toISOString())),
  );
  const [end, setEnd] = useState(() =>
    appointment
      ? toLocalInputValue(appointment.end_time)
      : addMinutes(toLocalInputValue(defaultStart.toISOString()), 60),
  );
  const [client, setClient] = useState<number | null>(appointment?.client ?? null);
  const [property, setProperty] = useState<number | null>(
    appointment?.property ?? null,
  );
  const [attendees, setAttendees] = useState<number[]>(
    appointment?.attendees ?? [],
  );
  const [contactName, setContactName] = useState(appointment?.contact_name ?? "");
  const [contactPhone, setContactPhone] = useState(appointment?.contact_phone ?? "");
  const [contactEmail, setContactEmail] = useState(appointment?.contact_email ?? "");
  const [address, setAddress] = useState(appointment?.address ?? "");
  const [offerUrl, setOfferUrl] = useState(appointment?.external_offer_url ?? "");
  const [description, setDescription] = useState(appointment?.description ?? "");
  const [notifyClient, setNotifyClient] = useState(false);
  // Zwinięte, dopóki nie są potrzebne (albo nie mają już zapisanej treści)
  const [contactOpen, setContactOpen] = useState(
    Boolean(
      appointment?.contact_name ||
        appointment?.contact_phone ||
        appointment?.contact_email,
    ),
  );
  const [descriptionOpen, setDescriptionOpen] = useState(
    Boolean(appointment?.description),
  );
  const [saving, setSaving] = useState(false);
  const [team, setTeam] = useState<TeamUser[]>([]);

  const meta = TYPES[type];
  const duration = minutesBetween(start, end);
  const durationOptions =
    duration && !DURATIONS.some((d) => d.minutes === duration)
      ? [...DURATIONS, { minutes: duration, label: `${duration} min` }]
      : DURATIONS;

  useEffect(() => {
    if (!meta.agents || team.length) return;
    let cancelled = false;
    listTeamUsers({ is_active: true })
      .then((r) => !cancelled && setTeam(r.results))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [meta.agents, team.length]);

  const colleagues = useMemo(
    () => team.filter((m) => m.id !== (appointment?.agent ?? user?.id)),
    [team, appointment?.agent, user?.id],
  );

  function changeStart(next: string) {
    // Zmiana początku przesuwa koniec, żeby czas trwania został ten sam.
    const keep = duration && duration > 0 ? duration : 60;
    setStart(next);
    if (next) setEnd(addMinutes(next, keep));
  }

  function validate(): string | null {
    if (!start || !end) return "Podaj początek i koniec.";
    if (new Date(end) <= new Date(start)) return "Koniec musi być po początku.";
    const hasContact = contactName.trim() !== "";
    if (type === "viewing" && !client) return "Oględziny wymagają klienta.";
    if (type === "viewing" && !property) return "Oględziny wymagają nieruchomości.";
    if ((type === "call" || type === "acquisition") && !client && !hasContact)
      return "Wybierz klienta albo podaj dane kontaktowe.";
    if (type === "meeting" && !client && !hasContact && attendees.length === 0)
      return "Dodaj klienta, osobę spoza bazy lub innego agenta.";
    if (type === "other" && !client && !hasContact && !description.trim()) {
      setDescriptionOpen(true);
      return "Dodaj opis albo uczestnika wydarzenia.";
    }
    return null;
  }

  async function save() {
    const problem = validate();
    if (problem) {
      error("Uzupełnij dane", problem);
      return;
    }
    setSaving(true);
    try {
      const body = {
        meeting_type: type,
        client,
        property: meta.property ? property : null,
        start_time: fromLocalInputValue(start),
        end_time: fromLocalInputValue(end),
        description: description.trim(),
        attendees: meta.agents ? attendees : [],
        contact_name: meta.contact ? contactName.trim() : "",
        contact_phone: meta.contact ? contactPhone.trim() : "",
        contact_email: meta.contact ? contactEmail.trim() : "",
        address: meta.address ? address.trim() : "",
        external_offer_url: meta.link ? offerUrl.trim() : "",
      };
      const notify = notifyClient && type !== "acquisition" && Boolean(client);
      if (appointment) {
        const updated = await updateAppointment(appointment.id, {
          ...body,
          status,
        });
        success("Zapisano", "Spotkanie zaktualizowane.");
        if (notify) {
          try {
            const sent = await notifyAppointmentClient(appointment.id);
            success("Wysłano", "Klient dostał e-mail z terminem.");
            onSaved(sent, false);
            return;
          } catch (e) {
            error(
              "Nie wysłano e-maila do klienta",
              e instanceof Error ? e.message : "Spróbuj ponownie.",
            );
          }
        }
        onSaved(updated, false);
      } else {
        const created = await createAppointment({
          ...body,
          status: "scheduled",
          notify_client: notify,
        });
        success(
          "Dodano",
          created.viewing
            ? "Oględziny w kalendarzu i w dzienniku oferty."
            : "Nowe spotkanie w kalendarzu.",
        );
        if (notify) {
          if (created.client_email_sent)
            success("Wysłano", "Klient dostał e-mail z terminem.");
          else
            error(
              "Nie wysłano e-maila do klienta",
              "Sprawdź, czy klient ma wpisany adres e-mail.",
            );
        }
        onSaved(created, true);
      }
    } catch (e) {
      error(
        "Nie zapisano",
        e instanceof Error ? e.message : "Nie udało się zapisać spotkania.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!appointment) return;
    if (!(await confirm({ title: "Usunąć spotkanie?", confirmLabel: "Usuń", danger: true }))) return;
    try {
      await deleteAppointment(appointment.id);
      success("Usunięto", "Spotkanie usunięte.");
      onDeleted(appointment.id);
    } catch (e) {
      error("Błąd", e instanceof Error ? e.message : "Nie udało się usunąć.");
    }
  }

  const subtitle = appointment ? (
    <>
      {appointment.client ? (
        <Link
          href={`/crm/clients/${appointment.client}`}
          className="text-primary hover:underline"
        >
          Otwórz klienta
        </Link>
      ) : (
        <span>{appointment.contact_name || "Bez klienta"}</span>
      )}
      {appointment.property ? (
        <>
          {" · "}
          <Link
            href={`/crm/properties/${appointment.property}`}
            className="text-primary hover:underline"
          >
            Oferta
          </Link>
        </>
      ) : null}
    </>
  ) : undefined;

  return (
    <Modal
      size="lg"
      title={
        readOnly ? "Spotkanie" : editing ? "Edytuj spotkanie" : "Nowe spotkanie"
      }
      subtitle={subtitle}
      onClose={onClose}
      footer={
        <>
          <div className="flex items-center gap-1">
            {editing && !readOnly ? (
              <button
                type="button"
                onClick={() => void remove()}
                className={`${buttonClass("ghost", "sm")} text-red-700`}
              >
                <Trash2 size={14} strokeWidth={1.75} aria-hidden />
                Usuń
              </button>
            ) : null}
            {editing ? (
              <button
                type="button"
                onClick={() => onAddToCalendar(appointment)}
                className={buttonClass("ghost", "sm")}
              >
                <CalendarCheck size={14} strokeWidth={1.75} aria-hidden />
                Do kalendarza
              </button>
            ) : null}
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className={buttonClass("ghost")}>
              {readOnly ? "Zamknij" : "Anuluj"}
            </button>
            {readOnly ? null : (
              <button
                type="button"
                disabled={saving}
                onClick={() => void save()}
                className={buttonClass("primary")}
              >
                {saving ? (
                  <Loader2 size={16} strokeWidth={1.75} className="animate-spin" aria-hidden />
                ) : null}
                {editing ? "Zapisz" : "Dodaj spotkanie"}
              </button>
            )}
          </div>
        </>
      }
    >
      {readOnly ? (
        <p className="rounded-agency bg-primary/[0.05] px-3 py-2 text-sm text-foreground/70">
          Zaproszono Cię na to spotkanie. Możesz je obejrzeć i dodać do kalendarza;
          zmienia je tylko osoba prowadząca albo administrator.
        </p>
      ) : null}

      <fieldset disabled={readOnly} className="space-y-3.5 border-0 p-0">
        <div
          role="radiogroup"
          aria-label="Rodzaj spotkania"
          className="flex flex-wrap gap-1.5"
        >
          {TYPE_ORDER.map((key) => {
            const m = TYPES[key];
            const Icon = m.icon;
            const active = key === type;
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={active}
                title={m.hint}
                onClick={() => setType(key)}
                className={[
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors disabled:cursor-default",
                  active
                    ? "border-primary bg-primary/10 font-medium text-primary"
                    : "border-primary/15 text-foreground/70 hover:border-primary/40",
                ].join(" ")}
              >
                <Icon size={14} strokeWidth={1.75} aria-hidden />
                {m.label}
              </button>
            );
          })}
        </div>

        <div className={`grid gap-3 ${editing ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          <FormField label="Początek">
            <input
              type="datetime-local"
              value={start}
              onChange={(e) => changeStart(e.target.value)}
              className={inputClass}
            />
          </FormField>
          <FormField label="Czas trwania">
            <select
              value={duration ?? 60}
              onChange={(e) => start && setEnd(addMinutes(start, Number(e.target.value)))}
              className={inputClass}
            >
              {durationOptions.map((d) => (
                <option key={d.minutes} value={d.minutes}>
                  {d.label}
                </option>
              ))}
            </select>
          </FormField>
          {editing ? (
            <FormField label="Status">
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as AppointmentStatus)}
                className={inputClass}
              >
                {(Object.keys(APPOINTMENT_STATUS_LABELS) as AppointmentStatus[]).map(
                  (st) => (
                    <option key={st} value={st}>
                      {APPOINTMENT_STATUS_LABELS[st]}
                    </option>
                  ),
                )}
              </select>
            </FormField>
          ) : null}
        </div>

        <ClientPicker
          label={type === "viewing" ? "Klient *" : "Klient z bazy"}
          value={client}
          onChange={(id) => setClient(id)}
          clearable={type !== "viewing"}
        />
        {meta.property ? (
          <PropertyPicker
            label={meta.property === "required" ? "Nieruchomość *" : "Nieruchomość"}
            value={property}
            onChange={(id) => setProperty(id)}
            clearable={meta.property !== "required"}
          />
        ) : null}

        {meta.agents ? (
          <div>
            <span className={labelTextClass}>Inni agenci</span>
            {colleagues.length === 0 ? (
              <p className="mt-1 text-xs text-foreground/50">Brak innych agentów.</p>
            ) : (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {colleagues.map((m) => {
                  const on = attendees.includes(m.id);
                  const name = `${m.first_name} ${m.last_name}`.trim() || m.email;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() =>
                        setAttendees((prev) =>
                          on ? prev.filter((x) => x !== m.id) : [...prev, m.id],
                        )
                      }
                      className={[
                        "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors",
                        on
                          ? "border-primary bg-primary/10 font-medium text-primary"
                          : "border-primary/15 text-foreground/65 hover:border-primary/40",
                      ].join(" ")}
                    >
                      {on ? <Check size={12} strokeWidth={2} aria-hidden /> : null}
                      {name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}

        {meta.contact ? (
          contactOpen || type === "acquisition" ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <FormField label={type === "acquisition" ? "Właściciel" : "Osoba spoza bazy"}>
                <input
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  className={inputClass}
                  placeholder="Imię i nazwisko"
                />
              </FormField>
              <FormField label="Telefon">
                <input
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className={inputClass}
                />
              </FormField>
              <FormField label="E-mail">
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className={inputClass}
                />
              </FormField>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setContactOpen(true)}
              className="text-sm font-medium text-primary hover:underline"
            >
              + Osoba spoza bazy klientów
            </button>
          )
        ) : null}

        {meta.address || meta.link ? (
          <div className={`grid gap-3 ${meta.address && meta.link ? "sm:grid-cols-2" : ""}`}>
            {meta.address ? (
              <FormField label={meta.address}>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className={inputClass}
                />
              </FormField>
            ) : null}
            {meta.link ? (
              <FormField label="Link do ogłoszenia">
                <input
                  type="url"
                  value={offerUrl}
                  onChange={(e) => setOfferUrl(e.target.value)}
                  className={inputClass}
                  placeholder="https://"
                />
              </FormField>
            ) : null}
          </div>
        ) : null}

        {descriptionOpen ? (
          <FormField label="Opis (wewnętrzny)">
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={inputClass}
              autoFocus={!editing}
            />
          </FormField>
        ) : (
          <button
            type="button"
            onClick={() => setDescriptionOpen(true)}
            className="block text-sm font-medium text-primary hover:underline"
          >
            + Dodaj opis
          </button>
        )}

        {type !== "acquisition" && client ? (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={notifyClient}
              onChange={(e) => setNotifyClient(e.target.checked)}
            />
            <span>
              Wyślij klientowi e-mail z terminem
              {appointment?.client_notified_at
                ? ` (wysłano ${formatDateTime(appointment.client_notified_at)})`
                : ""}
            </span>
          </label>
        ) : null}
      </fieldset>
    </Modal>
  );
}
