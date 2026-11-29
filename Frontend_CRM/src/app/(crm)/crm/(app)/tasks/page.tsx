/**
 * Zadania CRM — lista pogrupowana wg terminu albo tablica „do zrobienia / ukończone”.
 */
"use client";

import { useResource } from "@/lib/core/use-resource";
import { useMemo, useState } from "react";
import { CrmPageHeader } from "@/components/crm/shell/CrmPageHeader";
import {
  Check,
  ClipboardList,
  LayoutDashboard,
  List,
  Loader2,
  Plus,
} from "@/components/crm/icons";
import { ClientPicker } from "@/components/crm/clients/ClientSearchInput";
import { PropertyPicker } from "@/components/crm/properties/PropertyPicker";
import { AnimatePresence } from "motion/react";
import { AnimatedItem } from "@/components/crm/ui/AnimatedItem";
import { TaskItem } from "@/components/crm/tasks/TaskItem";
import {
  buttonClass,
  CardListSkeleton,
  EmptyState,
  FilterBar,
  FormField,
  inputClass,
  SearchField,
  SectionCard,
  SegmentedControl,
  useToast,
  useConfirm,
} from "@/components/crm/ui";
import {
  createTask,
  deleteTask,
  listTasks,
  updateTask,
  type CrmTask,
} from "@/lib/crm/tasks";
import { fromLocalInputValue } from "@/lib/crm/pipeline-labels";
import { groupTasks, TASK_GROUPS } from "@/lib/crm/task-groups";

type ViewMode = "list" | "board";

const VIEW_OPTIONS = [
  { value: "list" as const, label: "Lista", icon: List },
  { value: "board" as const, label: "Tablica", icon: LayoutDashboard },
];

const COMPLETION_OPTIONS = [
  { value: "", label: "Wszystkie" },
  { value: "0", label: "Otwarte" },
  { value: "1", label: "Ukończone" },
];

export default function CrmTasksPage() {
  const { success, error } = useToast();
  const confirm = useConfirm();
  const [view, setView] = useState<ViewMode>("list");
  const [filterCompleted, setFilterCompleted] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [q, setQ] = useState("");
  const [filterClient, setFilterClient] = useState<number | null>(null);
  const [filterProperty, setFilterProperty] = useState<number | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [clientId, setClientId] = useState<number | null>(null);
  const [propertyId, setPropertyId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const {
    data: rows,
    loading,
    setData: setRows,
  } = useResource<CrmTask[]>(
    () =>
      listTasks({
        completed: filterCompleted === "" ? undefined : filterCompleted,
        q: q.trim() || undefined,
        client: filterClient ?? undefined,
        property: filterProperty ?? undefined,
      }).then((r) => r.results),
    [filterCompleted, q, filterClient, filterProperty],
    {
      initial: [],
      resetOnError: true,
      errorMessage: "Nie udało się wczytać zadań.",
      debounceMs: 180,
    },
  );

  const groups = useMemo(() => groupTasks(rows), [rows]);
  const openTasks = useMemo(() => rows.filter((t) => !t.is_completed), [rows]);
  const doneTasks = groups.done;

  async function toggleComplete(task: CrmTask) {
    setBusyId(task.id);
    try {
      const updated = await updateTask(task.id, {
        is_completed: !task.is_completed,
      });
      setRows((prev) => prev.map((r) => (r.id === task.id ? updated : r)));
    } catch (e) {
      error(
        "Błąd",
        e instanceof Error ? e.message : "Nie udało się zaktualizować.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function onDelete(id: number) {
    if (!(await confirm({ title: "Usunąć to zadanie?", confirmLabel: "Usuń", danger: true }))) return;
    setBusyId(id);
    try {
      await deleteTask(id);
      setRows((prev) => prev.filter((r) => r.id !== id));
      success("Usunięto", "Zadanie usunięte.");
    } catch (e) {
      error("Błąd", e instanceof Error ? e.message : "Nie udało się usunąć.");
    } finally {
      setBusyId(null);
    }
  }

  async function onCreate() {
    if (!title.trim()) {
      error("Brak tytułu", "Podaj tytuł zadania.");
      return;
    }
    setSaving(true);
    try {
      const created = await createTask({
        title: title.trim(),
        due_date: dueDate ? fromLocalInputValue(dueDate) : null,
        client: clientId,
        property: propertyId,
      });
      setRows((prev) => [created, ...prev]);
      setTitle("");
      setDueDate("");
      setClientId(null);
      setPropertyId(null);
      setShowCreate(false);
      success("Dodano", "Nowe zadanie utworzone.");
    } catch (e) {
      error(
        "Błąd tworzenia",
        e instanceof Error ? e.message : "Nie udało się utworzyć zadania.",
      );
    } finally {
      setSaving(false);
    }
  }

  const renderItem = (task: CrmTask, index: number) => (
    <AnimatedItem key={task.id} index={index}>
      <TaskItem
        task={task}
        busy={busyId === task.id}
        onToggle={(t) => void toggleComplete(t)}
        onDelete={(id) => void onDelete(id)}
      />
    </AnimatedItem>
  );

  return (
    <section className="space-y-6">
      <CrmPageHeader
        title="Zadania"
        description="Terminy, ukończenie i powiązania z klientem lub ofertą."
        icon={ClipboardList}
        actions={
          <>
            <SegmentedControl
              ariaLabel="Widok zadań"
              value={view}
              onChange={setView}
              options={VIEW_OPTIONS}
            />
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className={buttonClass("primary")}
            >
              <Plus size={16} strokeWidth={1.75} aria-hidden />
              Nowe zadanie
            </button>
          </>
        }
      />

      {showCreate ? (
        <SectionCard
          title="Nowe zadanie"
          subtitle="Termin i powiązania są opcjonalne."
        >
          <div className="space-y-4">
            <FormField label="Tytuł">
              <input
                value={title}
                autoFocus
                onChange={(e) => setTitle(e.target.value)}
                placeholder="np. Zadzwonić do klienta w sprawie oferty"
                className={inputClass}
              />
            </FormField>
            <div className="grid gap-3.5 sm:grid-cols-3">
              <FormField label="Termin">
                <input
                  type="datetime-local"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className={inputClass}
                />
              </FormField>
              <ClientPicker
                label="Klient"
                value={clientId}
                onChange={(id) => setClientId(id)}
              />
              <PropertyPicker
                label="Oferta"
                value={propertyId}
                onChange={(id) => setPropertyId(id)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className={buttonClass("ghost")}
              >
                Anuluj
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void onCreate()}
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
                  <Plus size={16} strokeWidth={1.75} aria-hidden />
                )}
                Utwórz zadanie
              </button>
            </div>
          </div>
        </SectionCard>
      ) : null}

      <FilterBar
        resultCount={loading ? undefined : rows.length}
        hasActiveFilters={
          filterCompleted !== "" ||
          Boolean(q) ||
          filterClient != null ||
          filterProperty != null
        }
        onReset={() => {
          setFilterCompleted("");
          setQ("");
          setFilterClient(null);
          setFilterProperty(null);
        }}
      >
        <SearchField
          value={q}
          onChange={setQ}
          placeholder="Tytuł, klient, oferta…"
        />
        <div className="w-full sm:w-56">
          <ClientPicker
            label="Klient"
            value={filterClient}
            onChange={(id) => setFilterClient(id)}
          />
        </div>
        <div className="w-full sm:w-64">
          <PropertyPicker
            label="Oferta"
            value={filterProperty}
            onChange={(id) => setFilterProperty(id)}
          />
        </div>
        <SegmentedControl
          ariaLabel="Filtr ukończenia"
          value={filterCompleted}
          onChange={setFilterCompleted}
          options={COMPLETION_OPTIONS}
        />
      </FilterBar>

      {loading ? (
        <CardListSkeleton count={3} />
      ) : rows.length === 0 ? (
        <EmptyState
          title="Brak zadań"
          description="Dodaj pierwsze zadanie albo zmień filtr."
          icon={ClipboardList}
        />
      ) : view === "list" ? (
        <div className="space-y-6">
          {TASK_GROUPS.map(({ key, label }) =>
            groups[key].length === 0 ? null : (
              <div key={key} className="space-y-2.5">
                <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-foreground/50">
                  {label}
                  <span
                    className={[
                      "rounded-full px-2 py-0.5 text-[11px] tabular-nums",
                      key === "overdue"
                        ? "bg-red-500/10 text-red-700"
                        : "bg-foreground/8 text-foreground/55",
                    ].join(" ")}
                  >
                    {groups[key].length}
                  </span>
                </h2>
                <AnimatePresence initial={false}>
                  {groups[key].map(renderItem)}
                </AnimatePresence>
              </div>
            ),
          )}
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <div className="space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-foreground/50">
              Do zrobienia ({openTasks.length})
            </h2>
            {openTasks.length === 0 ? (
              <EmptyState
                title="Brak otwartych zadań"
                className="py-8"
                icon={ClipboardList}
              />
            ) : (
              <AnimatePresence initial={false}>
                {openTasks.map(renderItem)}
              </AnimatePresence>
            )}
          </div>
          <div className="space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-foreground/50">
              Ukończone ({doneTasks.length})
            </h2>
            {doneTasks.length === 0 ? (
              <EmptyState
                title="Brak ukończonych"
                className="py-8"
                icon={Check}
              />
            ) : (
              <AnimatePresence initial={false}>
                {doneTasks.map(renderItem)}
              </AnimatePresence>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
