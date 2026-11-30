/** Skrzynka leadów ze strony publicznej */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/crm/auth/AuthProvider";
import { CrmPageHeader } from "@/components/crm/shell/CrmPageHeader";
import { Inbox, Plus } from "@/components/crm/icons";
import { AnimatePresence } from "motion/react";
import { LeadCard } from "@/components/crm/leads/LeadCard";
import { LeadCreateDialog } from "@/components/crm/leads/LeadCreateDialog";
import { LeadMeetingDialog } from "@/components/crm/leads/LeadMeetingDialog";
import { AddToCalendarDialog } from "@/components/crm/calendar/AddToCalendarDialog";
import { AnimatedItem } from "@/components/crm/ui/AnimatedItem";
import {
  CardListSkeleton,
  EmptyState,
  FilterBar,
  SearchField,
  SegmentedControl,
  buttonClass,
  useConfirm,
  useToast,
} from "@/components/crm/ui";
import { labelTextClass } from "@/components/crm/ui/form";
import {
  convertLead,
  deleteLead,
  listLeads,
  updateLead,
  type CrmLead,
} from "@/lib/crm/leads";
import { LEAD_STATUS_LABELS, LEAD_STATUSES } from "@/lib/crm/pipeline-labels";
import type { Appointment } from "@/types/crm";


export default function CrmLeadsPage() {
  const router = useRouter();
  const { success, error } = useToast();
  const confirm = useConfirm();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<CrmLead[]>([]);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  // agent domyślnie widzi swoje leady (może przełączyć na wszystkie), a admin wszystkie
  const { isAdmin } = useAuth();
  const defaultMine = isAdmin ? "" : "me";
  const [mine, setMine] = useState(defaultMine);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [meetingLead, setMeetingLead] = useState<CrmLead | null>(null);
  const [calendarAppt, setCalendarAppt] = useState<Appointment | null>(null);

  const hasActiveFilters = Boolean(q || status || mine !== defaultMine);

  const counts = useMemo(() => {
    const c: Record<string, number> = { "": rows.length };
    for (const r of rows) c[r.status] = (c[r.status] ?? 0) + 1;
    return c;
  }, [rows]);
  const statusFilters = useMemo(
    () => [
      { value: "", label: `Wszystkie · ${counts[""]}` },
      ...LEAD_STATUSES.map((st) => ({
        value: st as string,
        label: `${LEAD_STATUS_LABELS[st]} · ${counts[st] ?? 0}`,
      })),
    ],
    [counts],
  );
  const visible = useMemo(
    () => (status ? rows.filter((r) => r.status === status) : rows),
    [rows, status],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // status filtrujemy w przeglądarce, żeby przy zakładkach pokazać liczniki
      const data = await listLeads({
        q: q || undefined,
        agent: mine ? "me" : undefined,
      });
      setRows(data.results);
    } catch (e) {
      error(
        "Błąd leadów",
        e instanceof Error ? e.message : "Nie udało się wczytać leadów.",
      );
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [q, mine, error]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 180);
    return () => window.clearTimeout(t);
  }, [load]);

  async function onStatusChange(id: number, next: string) {
    setBusyId(id);
    try {
      const updated = await updateLead(id, { status: next });
      setRows((prev) => prev.map((r) => (r.id === id ? updated : r)));
      success("Zapisano", "Status leada zaktualizowany.");
    } catch (e) {
      error(
        "Błąd statusu",
        e instanceof Error ? e.message : "Nie udało się zmienić statusu.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function onDelete(lead: CrmLead) {
    const ok = await confirm({
      title: `Usunąć lead „${lead.name}”?`,
      description: "Klient utworzony z tego leada zostanie. Usunięcie leada jest nieodwracalne.",
      confirmLabel: "Usuń",
      danger: true,
    });
    if (!ok) return;
    setBusyId(lead.id);
    try {
      await deleteLead(lead.id);
      setRows((prev) => prev.filter((r) => r.id !== lead.id));
      success("Usunięto", "Zrealizowany lead został usunięty.");
    } catch (e) {
      error(
        "Błąd usuwania",
        e instanceof Error ? e.message : "Nie udało się usunąć leada.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function onConvert(id: number) {
    setBusyId(id);
    try {
      const result = await convertLead(id);
      setRows((prev) => prev.map((r) => (r.id === id ? result.lead : r)));
      success(
        "Skonwertowano",
        "Utworzono klienta. Możesz uzupełnić jego wymagania.",
      );
      router.push(`/crm/clients/${result.client.id}`);
    } catch (e) {
      error(
        "Błąd konwersji",
        e instanceof Error ? e.message : "Nie udało się skonwertować leada.",
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="space-y-6">
      <CrmPageHeader
        title="Leady"
        description="Zgłoszenia od klientów"
        icon={Inbox}
        actions={
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className={buttonClass("primary")}
          >
            <Plus size={16} strokeWidth={1.75} aria-hidden />
            Nowy lead
          </button>
        }
      />

      <FilterBar
        resultCount={loading ? undefined : visible.length}
        hasActiveFilters={hasActiveFilters}
        onReset={() => {
          setQ("");
          setStatus("");
          setMine(defaultMine);
        }}
      >
        <SearchField
          value={q}
          onChange={setQ}
          placeholder="Imię, e-mail, telefon, oferta…"
        />
        <div>
          <span className={labelTextClass}>Opiekun</span>
          <div className="mt-1">
            <SegmentedControl
              ariaLabel="Filtr opiekuna leada"
              value={mine}
              onChange={setMine}
              options={[
                { value: "", label: "Wszystkie" },
                { value: "me", label: "Moje" },
              ]}
            />
          </div>
        </div>
        <div>
          <span className={labelTextClass}>Status</span>
          <div className="mt-1">
            <SegmentedControl
              ariaLabel="Filtr statusu leada"
              value={status}
              onChange={setStatus}
              options={statusFilters}
            />
          </div>
        </div>
      </FilterBar>

      {loading ? (
        <CardListSkeleton />
      ) : visible.length === 0 ? (
        <EmptyState
          title={hasActiveFilters ? "Brak wyników" : "Brak leadów"}
          description={
            hasActiveFilters
              ? "Żaden lead nie pasuje do wybranych filtrów."
              : "Gdy ktoś wyśle formularz z oferty albo dodasz lead ręcznie, pojawi się tutaj."
          }
          icon={Inbox}
        />
      ) : (
        <div className="space-y-2">
          <AnimatePresence initial={false}>
            {visible.map((lead, i) => (
              <AnimatedItem key={lead.id} index={i}>
                <LeadCard
                  lead={lead}
                  busy={busyId === lead.id}
                  onStatusChange={(id, next) => void onStatusChange(id, next)}
                  onConvert={(id) => void onConvert(id)}
                  onSchedule={setMeetingLead}
                  onDelete={(l) => void onDelete(l)}
                />
              </AnimatedItem>
            ))}
          </AnimatePresence>
        </div>
      )}

      {showCreate ? (
        <LeadCreateDialog
          onClose={() => setShowCreate(false)}
          onCreated={(lead) => {
            setRows((prev) => [lead, ...prev]);
            setShowCreate(false);
          }}
        />
      ) : null}
      {meetingLead ? (
        <LeadMeetingDialog
          lead={meetingLead}
          onClose={() => setMeetingLead(null)}
          onScheduled={(lead, appointment) => {
            setRows((prev) => prev.map((r) => (r.id === lead.id ? lead : r)));
            setMeetingLead(null);
            setCalendarAppt(appointment);
          }}
        />
      ) : null}
      {calendarAppt ? (
        <AddToCalendarDialog
          appointment={calendarAppt}
          onClose={() => setCalendarAppt(null)}
        />
      ) : null}
    </section>
  );
}
