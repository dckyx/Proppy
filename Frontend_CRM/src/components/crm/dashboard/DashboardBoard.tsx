/**
 * Pulpit: drag & drop, stałe rozmiary widżetów z katalogu.
 */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import GridLayout, { WidthProvider } from "react-grid-layout";
import type { Layout as RglItem } from "react-grid-layout";
import { GripVertical, Plus } from "@/components/crm/icons";
import { useToast } from "@/components/crm/ui";
import { useAuth } from "@/components/crm/auth/AuthProvider";
import {
  DASHBOARD_CATALOG,
  DASHBOARD_GROUPS,
  DEFAULT_DASHBOARD_LAYOUT,
  GRID_COLS,
  fixedSize,
  getDashboardLayout,
  saveDashboardLayout,
  sizeToWh,
  widgetMeta,
  type DashboardWidgetId,
  type DashboardWidgetItem,
} from "@/lib/crm/dashboard";
import { PanelEmpty, PanelError, PanelLoading } from "./asyncState";
import {
  AppointmentsTodayWidget,
  MatchesSummaryWidget,
  NewLeadsWidget,
  OpenTasksWidget,
  PropertiesStatusWidget,
  QuickActionsWidget,
  StatsKpisWidget,
  WeekAppointmentsWidget,
} from "./DashboardWidgets";
import {
  OfficeActivityWidget,
  OfficeAgentsWidget,
  OfficeContractsWidget,
  OfficeLeadsWidget,
  OfficePricesWidget,
  OfficePropertiesWidget,
} from "./OfficeStatsWidgets";
import { MarketTrendWidget } from "./MarketWidgets";

const AutoGrid = WidthProvider(GridLayout);

const ROW_H = 96;
const MARGIN: [number, number] = [16, 16];

function renderWidget(
  id: DashboardWidgetId,
  editing: boolean,
  onRemove: () => void,
) {
  const common = { editing, onRemove };
  switch (id) {
    case "stats_kpis":
      return <StatsKpisWidget {...common} />;
    case "appointments_today":
      return <AppointmentsTodayWidget {...common} />;
    case "open_tasks":
      return <OpenTasksWidget {...common} />;
    case "new_leads":
      return <NewLeadsWidget {...common} />;
    case "matches_summary":
      return <MatchesSummaryWidget {...common} />;
    case "quick_actions":
      return <QuickActionsWidget {...common} />;
    case "properties_status":
      return <PropertiesStatusWidget {...common} />;
    case "week_appointments":
      return <WeekAppointmentsWidget {...common} />;
    case "office_properties":
      return <OfficePropertiesWidget {...common} />;
    case "office_leads":
      return <OfficeLeadsWidget {...common} />;
    case "office_activity":
      return <OfficeActivityWidget {...common} />;
    case "office_contracts":
      return <OfficeContractsWidget {...common} />;
    case "office_agents":
      return <OfficeAgentsWidget {...common} />;
    case "office_prices":
      return <OfficePricesWidget {...common} />;
    case "market_prices":
      return <MarketTrendWidget {...common} />;
    default:
      return null;
  }
}

function WidgetChrome({
  item,
  editing,
  onRemove,
}: {
  item: DashboardWidgetItem;
  editing: boolean;
  onRemove: () => void;
}) {
  return (
    <div className="dashboard-widget relative flex h-full min-h-0 flex-col">
      {editing ? (
        <div className="pointer-events-none absolute left-2 top-2 z-20">
          <button
            type="button"
            className="dashboard-drag-handle pointer-events-auto inline-flex cursor-grab items-center gap-1 rounded-md border border-primary/15 bg-background/95 px-1.5 py-1 text-foreground/50 shadow-sm active:cursor-grabbing"
            aria-label="Przeciągnij widżet"
            title="Przeciągnij"
          >
            <GripVertical size={14} strokeWidth={1.75} aria-hidden />
          </button>
        </div>
      ) : null}
      <div className={["h-full min-h-0", editing ? "pt-9" : ""].join(" ")}>
        {renderWidget(item.id, editing, onRemove)}
      </div>
    </div>
  );
}

function itemsToLayout(items: DashboardWidgetItem[]): RglItem[] {
  return items.map((item) => {
    const size = fixedSize(item.id);
    const { w, h } = sizeToWh(size);
    return {
      i: item.id,
      x: item.x,
      y: item.y,
      w,
      h,
      minW: w,
      maxW: w,
      minH: h,
      maxH: h,
      isResizable: false,
    };
  });
}

function layoutToItems(
  layout: RglItem[],
  prev: DashboardWidgetItem[],
): DashboardWidgetItem[] {
  const byId = new Map(prev.map((w) => [w.id, w]));
  return layout
    .map((cell) => {
      const prevItem = byId.get(cell.i as DashboardWidgetId);
      if (!prevItem) return null;
      return {
        id: prevItem.id,
        size: fixedSize(prevItem.id),
        x: cell.x,
        y: cell.y,
      };
    })
    .filter(Boolean) as DashboardWidgetItem[];
}

function appendWidget(
  prev: DashboardWidgetItem[],
  id: DashboardWidgetId,
): DashboardWidgetItem[] {
  const meta = widgetMeta(id);
  if (!meta || prev.some((w) => w.id === id)) return prev;
  const size = meta.size;
  const maxY = prev.reduce((acc, w) => {
    const { h } = sizeToWh(fixedSize(w.id));
    return Math.max(acc, w.y + h);
  }, 0);
  return [...prev, { id, size, x: 0, y: maxY }];
}

function sameLayout(
  a: DashboardWidgetItem[],
  b: DashboardWidgetItem[],
): boolean {
  if (a.length !== b.length) return false;
  const map = new Map(b.map((w) => [w.id, w]));
  return a.every((w) => {
    const o = map.get(w.id);
    return !!o && o.x === w.x && o.y === w.y;
  });
}

export function DashboardBoard() {
  const { success, error } = useToast();
  const [widgets, setWidgets] = useState<DashboardWidgetItem[]>(
    DEFAULT_DASHBOARD_LAYOUT.map((w) => ({ ...w })),
  );
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const { isAdmin } = useAuth();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<DashboardWidgetItem[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const interacting = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    void getDashboardLayout()
      .then((layout) => {
        if (!cancelled) setWidgets(layout);
      })
      .catch((e) => {
        if (!cancelled) {
          setWidgets(DEFAULT_DASHBOARD_LAYOUT.map((w) => ({ ...w })));
          setLoadError(
            e instanceof Error
              ? e.message
              : "Nie udało się wczytać układu pulpitu.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const view = draft ?? widgets;
  const layout = useMemo(() => itemsToLayout(view), [view]);

  const availableToAdd = useMemo(
    () =>
      DASHBOARD_CATALOG.filter(
        (w) => (!w.admin || isAdmin) && !view.some((item) => item.id === w.id),
      ),
    [view, isAdmin],
  );

  const persist = useCallback(
    async (next: DashboardWidgetItem[]) => {
      setSaving(true);
      try {
        const saved = await saveDashboardLayout(next);
        setWidgets(saved);
        setDraft(null);
        success("Pulpit", "Układ widżetów zapisany.");
      } catch (e) {
        error(
          "Błąd",
          e instanceof Error ? e.message : "Nie udało się zapisać układu.",
        );
      } finally {
        setSaving(false);
      }
    },
    [error, success],
  );

  function updateDraft(
    updater: (prev: DashboardWidgetItem[]) => DashboardWidgetItem[],
  ) {
    setDraft((prev) => updater(prev ?? widgets));
  }

  function startEditing() {
    setDraft(widgets.map((w) => ({ ...w })));
    setEditing(true);
  }

  function cancelEditing() {
    setEditing(false);
    setPickerOpen(false);
    setDraft(null);
  }

  function removeWidget(id: DashboardWidgetId) {
    updateDraft((prev) => prev.filter((w) => w.id !== id));
  }

  function addWidget(id: DashboardWidgetId) {
    updateDraft((prev) => appendWidget(prev, id));
    setPickerOpen(false);
  }

  function onDragStart() {
    interacting.current = true;
  }

  function onDragStop(nextLayout: RglItem[]) {
    interacting.current = false;
    if (!editing) return;
    updateDraft((prev) => {
      const next = layoutToItems(nextLayout, prev);
      return sameLayout(next, prev) ? prev : next;
    });
  }

  function onLayoutChange(nextLayout: RglItem[]) {
    if (!editing || interacting.current) return;
    updateDraft((prev) => {
      const next = layoutToItems(nextLayout, prev);
      return sameLayout(next, prev) ? prev : next;
    });
  }

  async function finishEditing() {
    const next = draft ?? widgets;
    setEditing(false);
    setPickerOpen(false);
    await persist(next);
  }

  if (loading) {
    return <PanelLoading label="Ładowanie widżetów…" />;
  }

  return (
    <div className="space-y-3">
      {loadError ? (
        <PanelError
          message={`${loadError} Pokazano układ domyślny.`}
          onRetry={() => setReloadKey((k) => k + 1)}
        />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-foreground/50">
          {view.length} {view.length === 1 ? "widżet" : "widżetów"}
          {editing ? " (przeciągnij uchwytem)" : ""}
        </p>
        <div className="flex flex-wrap gap-2">
          {editing ? (
            <>
              <button
                type="button"
                onClick={() => setPickerOpen((v) => !v)}
                disabled={availableToAdd.length === 0}
                className="inline-flex items-center gap-1.5 rounded-agency border border-primary/15 bg-background px-3 py-1.5 text-xs font-medium text-primary disabled:opacity-40"
              >
                <Plus size={13} strokeWidth={1.75} aria-hidden />
                Dodaj
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void finishEditing()}
                className="rounded-agency bg-primary px-3 py-1.5 text-xs font-medium text-background disabled:opacity-50"
              >
                {saving ? "Zapisywanie…" : "Zapisz"}
              </button>
              <button
                type="button"
                onClick={cancelEditing}
                className="rounded-agency px-3 py-1.5 text-xs text-foreground/55 hover:text-primary"
              >
                Anuluj
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={startEditing}
              className="rounded-agency border border-primary/15 bg-background px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary/5"
            >
              Edytuj układ
            </button>
          )}
        </div>
      </div>

      {pickerOpen ? (
        <div className="rounded-agency border border-primary/10 bg-background p-4">
          <h3 className="text-sm font-semibold text-foreground">Dodaj widżet</h3>
          {availableToAdd.length === 0 ? (
            <p className="mt-2 text-xs text-foreground/45">
              Wszystkie widżety są już na pulpicie.
            </p>
          ) : (
            <div className="mt-3 space-y-4">
              {DASHBOARD_GROUPS.map((group) => {
                const items = availableToAdd.filter((w) => w.group === group);
                if (items.length === 0) return null;
                return (
                  <section key={group} aria-label={group}>
                    <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-foreground/45">
                      {group}
                    </h4>
                    <ul className="grid gap-2 sm:grid-cols-2">
                      {items.map((w) => (
                        <li key={w.id}>
                          <button
                            type="button"
                            onClick={() => addWidget(w.id)}
                            className="flex w-full flex-col items-start rounded-agency border border-primary/10 px-3 py-2.5 text-left hover:border-primary/25 hover:bg-primary/[0.03]"
                          >
                            <span className="text-sm font-medium text-primary">
                              {w.title}
                            </span>
                            <span className="mt-0.5 text-xs text-foreground/50">
                              {w.description}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {view.length === 0 ? (
        <PanelEmpty>
          <p>Pulpit jest pusty.</p>
          {!editing ? (
            <button
              type="button"
              onClick={startEditing}
              className="mt-3 rounded-agency bg-primary px-3 py-1.5 text-xs font-medium text-background"
            >
              Edytuj układ
            </button>
          ) : null}
        </PanelEmpty>
      ) : (
        <div className="dashboard-grid">
          <AutoGrid
            className="layout"
            layout={layout}
            cols={GRID_COLS}
            rowHeight={ROW_H}
            margin={MARGIN}
            containerPadding={[0, 0]}
            compactType="vertical"
            preventCollision={false}
            isDraggable={editing}
            isResizable={false}
            draggableHandle=".dashboard-drag-handle"
            onDragStart={onDragStart}
            onDragStop={onDragStop}
            onLayoutChange={onLayoutChange}
            useCSSTransforms
          >
            {view.map((item) => (
              <div key={item.id} className="h-full">
                <WidgetChrome
                  item={item}
                  editing={editing}
                  onRemove={() => removeWidget(item.id)}
                />
              </div>
            ))}
          </AutoGrid>
        </div>
      )}
    </div>
  );
}
