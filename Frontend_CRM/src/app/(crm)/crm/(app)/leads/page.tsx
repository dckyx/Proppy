/**
 * Skrzynka leadów ze strony publicznej — status i konwersja na klienta.
 * Każdy lead to osobna karta, bo zawiera wiadomość i powiązaną ofertę.
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CrmPageHeader } from "@/components/crm/CrmPageHeader";
import { Inbox } from "@/components/crm/icons";
import { AnimatePresence } from "motion/react";
import { LeadCard } from "@/components/crm/leads/LeadCard";
import { AnimatedItem } from "@/components/crm/ui/AnimatedItem";
import {
  CardListSkeleton,
  EmptyState,
  FilterBar,
  SearchField,
  SegmentedControl,
  useToast,
} from "@/components/crm/ui";
import { labelTextClass } from "@/components/crm/ui/form";
import {
  convertLead,
  listLeads,
  updateLead,
  type CrmLead,
} from "@/lib/crm/leads";
import { LEAD_STATUS_LABELS, LEAD_STATUSES } from "@/lib/crm/pipeline-labels";

const STATUS_FILTERS = [
  { value: "", label: "Wszystkie" },
  ...LEAD_STATUSES.map((s) => ({
    value: s as string,
    label: LEAD_STATUS_LABELS[s],
  })),
];

export default function CrmLeadsPage() {
  const router = useRouter();
  const { success, error } = useToast();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<CrmLead[]>([]);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);

  const hasActiveFilters = Boolean(q || status);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listLeads({
        q: q || undefined,
        status: status || undefined,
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
  }, [q, status, error]);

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
        description="Zgłoszenia ze strony biura: status i zamiana na klienta."
        icon={Inbox}
      />

      <FilterBar
        resultCount={loading ? undefined : rows.length}
        hasActiveFilters={hasActiveFilters}
        onReset={() => {
          setQ("");
          setStatus("");
        }}
      >
        <SearchField
          value={q}
          onChange={setQ}
          placeholder="Imię, e-mail, telefon, oferta…"
        />
        <div>
          <span className={labelTextClass}>Status</span>
          <div className="mt-1">
            <SegmentedControl
              ariaLabel="Filtr statusu leada"
              value={status}
              onChange={setStatus}
              options={STATUS_FILTERS}
            />
          </div>
        </div>
      </FilterBar>

      {loading ? (
        <CardListSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState
          title={hasActiveFilters ? "Brak wyników" : "Brak leadów"}
          description={
            hasActiveFilters
              ? "Żaden lead nie pasuje do wybranych filtrów."
              : "Gdy ktoś wyśle formularz z oferty, pojawi się tutaj."
          }
          icon={Inbox}
        />
      ) : (
        <div className="space-y-3">
          <AnimatePresence initial={false}>
            {rows.map((lead, i) => (
              <AnimatedItem key={lead.id} index={i}>
                <LeadCard
                  lead={lead}
                  busy={busyId === lead.id}
                  onStatusChange={(id, next) => void onStatusChange(id, next)}
                  onConvert={(id) => void onConvert(id)}
                />
              </AnimatedItem>
            ))}
          </AnimatePresence>
        </div>
      )}
    </section>
  );
}
