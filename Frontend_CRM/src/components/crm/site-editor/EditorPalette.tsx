/**
 * Lewy panel edytora: paleta modułów (przeciągnij na podgląd albo kliknij)
 * oraz lista warstw — struktura strony z sortowaniem (dnd-kit).
 */
"use client";

import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ChartColumn,
  Eye,
  EyeOff,
  Filter,
  GripVertical,
  Image,
  Layers,
  LayoutGrid,
  List,
  MapPin,
  Megaphone,
  PanelTop,
  Phone,
  Plus,
  Type,
  Users,
  type LucideIcon,
} from "@/components/crm/icons";
import { DND_NEW_MODULE } from "@/lib/site/editor/protocol";
import {
  MAX_MODULES,
  MODULE_DESCRIPTIONS,
  MODULE_LABELS,
  MODULE_TYPES,
  resolveStyle,
  type ModuleSize,
  type SiteModule,
  type SiteModuleType,
} from "@/lib/site/layout";
import { resolveLocalized } from "@/lib/site/localized";

export const MODULE_ICONS: Record<SiteModuleType, LucideIcon> = {
  hero: PanelTop,
  featured: LayoutGrid,
  text: Type,
  image: Image,
  stats: ChartColumn,
  cta: Megaphone,
  contact: Phone,
  team: Users,
  listings: List,
  filters: Filter,
  map: MapPin,
};

/** Skrót rozmiaru na liście warstw. */
const SIZE_BADGE: Record<ModuleSize, string> = {
  small: "S",
  medium: "M",
  large: "L",
};

/** Krótki opis modułu na liście warstw (pierwszy tekst z treści). */
function moduleSummary(mod: SiteModule): string {
  const p = mod.props as Record<string, unknown>;
  return resolveLocalized(p.headline ?? p.title ?? "", "pl");
}

/* ------------------------------------------------------------------ */
/* Paleta                                                              */
/* ------------------------------------------------------------------ */

export function ModulePalette({
  count,
  types = MODULE_TYPES,
  onAdd,
  onPaletteDrag,
}: {
  count: number;
  /** Moduły dostępne na bieżącej stronie (strona ofert ma własny zestaw). */
  types?: readonly SiteModuleType[];
  onAdd: (type: SiteModuleType) => void;
  /** Informacja dla podglądu, że trwa przeciąganie z palety (null = koniec). */
  onPaletteDrag: (type: SiteModuleType | null) => void;
}) {
  const full = count >= MAX_MODULES;
  return (
    <div>
      <PanelTitle>Dodaj moduł</PanelTitle>
      <p className="mb-2 px-1 text-[11px] leading-snug text-foreground/45">
        Przeciągnij na podgląd lub kliknij, aby dodać pod zaznaczonym.
      </p>
      <ul className="grid grid-cols-2 gap-1.5 xl:grid-cols-1">
        {types.map((type) => {
          const Icon = MODULE_ICONS[type];
          return (
            <li key={type}>
              <button
                type="button"
                draggable={!full}
                disabled={full}
                onClick={() => onAdd(type)}
                onDragStart={(e) => {
                  e.dataTransfer.setData(DND_NEW_MODULE, type);
                  e.dataTransfer.setData("text/plain", MODULE_LABELS[type]);
                  e.dataTransfer.effectAllowed = "copy";
                  onPaletteDrag(type);
                }}
                onDragEnd={() => onPaletteDrag(null)}
                title={MODULE_DESCRIPTIONS[type]}
                className="group flex w-full cursor-grab items-center gap-2.5 rounded-agency border border-primary/10 bg-background px-2.5 py-2 text-left transition hover:border-primary/30 hover:shadow-sm active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/[0.06] text-primary">
                  <Icon size={16} strokeWidth={1.75} aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium text-primary">
                    {MODULE_LABELS[type]}
                  </span>
                  <span className="hidden truncate text-[11px] text-foreground/45 xl:block">
                    {MODULE_DESCRIPTIONS[type]}
                  </span>
                </span>
                <Plus
                  size={14}
                  strokeWidth={1.75}
                  aria-hidden
                  className="text-foreground/30 group-hover:text-primary"
                />
              </button>
            </li>
          );
        })}
      </ul>
      {full ? (
        <p className="mt-2 px-1 text-[11px] text-amber-700">
          Osiągnięto limit {MAX_MODULES} modułów.
        </p>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Warstwy                                                             */
/* ------------------------------------------------------------------ */

export function LayersList({
  modules,
  selectedId,
  onSelect,
  onToggle,
  onReorder,
}: {
  modules: SiteModule[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onToggle: (id: string) => void;
  onReorder: (fromIndex: number, toIndex: number) => void;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const from = modules.findIndex((m) => m.id === active.id);
    const to = modules.findIndex((m) => m.id === over.id);
    if (from >= 0 && to >= 0) onReorder(from, to);
  }

  return (
    <div>
      <PanelTitle icon={Layers}>Struktura strony</PanelTitle>
      {modules.length === 0 ? (
        <p className="px-1 py-4 text-xs text-foreground/45">Brak modułów.</p>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={onDragEnd}
        >
          <SortableContext
            items={modules.map((m) => m.id)}
            strategy={verticalListSortingStrategy}
          >
            <ol className="space-y-1" aria-label="Moduły strony głównej">
              {modules.map((m, i) => (
                <LayerRow
                  key={m.id}
                  module={m}
                  index={i}
                  selected={m.id === selectedId}
                  onSelect={() => onSelect(m.id)}
                  onToggle={() => onToggle(m.id)}
                />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      )}
    </div>
  );
}

function LayerRow({
  module,
  index,
  selected,
  onSelect,
  onToggle,
}: {
  module: SiteModule;
  index: number;
  selected: boolean;
  onSelect: () => void;
  onToggle: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: module.id });
  const Icon = MODULE_ICONS[module.type];
  const enabled = module.enabled !== false;

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={[
        "flex items-center gap-1 rounded-md border px-1 py-1 text-xs",
        selected
          ? "border-sky-500/60 bg-sky-500/[0.08]"
          : "border-transparent hover:bg-primary/[0.04]",
        isDragging ? "relative z-10 bg-background shadow-md" : "",
      ].join(" ")}
    >
      <button
        type="button"
        className="cursor-grab touch-none rounded p-1 text-foreground/35 hover:text-primary active:cursor-grabbing"
        aria-label={`Przeciągnij moduł ${index + 1}, aby zmienić kolejność`}
        {...attributes}
        {...listeners}
      >
        <GripVertical size={14} strokeWidth={1.75} aria-hidden />
      </button>
      <button
        type="button"
        onClick={onSelect}
        className={`flex min-w-0 flex-1 items-center gap-2 text-left ${enabled ? "" : "opacity-45"}`}
      >
        <Icon
          size={14}
          strokeWidth={1.75}
          aria-hidden
          className="shrink-0 text-primary/70"
        />
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 truncate font-medium text-primary">
            {MODULE_LABELS[module.type]}
            <span
              className="rounded bg-primary/[0.07] px-1 text-[10px] font-semibold text-primary/60"
              title="Rozmiar modułu"
            >
              {SIZE_BADGE[resolveStyle(module).size]}
            </span>
          </span>
          <span className="block truncate text-[11px] text-foreground/45">
            {moduleSummary(module) || "-"}
          </span>
        </span>
      </button>
      <button
        type="button"
        onClick={onToggle}
        className="rounded p-1 text-foreground/40 hover:text-primary"
        aria-label={enabled ? "Ukryj moduł" : "Pokaż moduł"}
        title={enabled ? "Ukryj na stronie" : "Pokaż na stronie"}
      >
        {enabled ? (
          <Eye size={14} strokeWidth={1.75} aria-hidden />
        ) : (
          <EyeOff size={14} strokeWidth={1.75} aria-hidden />
        )}
      </button>
    </li>
  );
}

function PanelTitle({
  children,
  icon: Icon,
}: {
  children: React.ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <p className="mb-2 flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-foreground/45">
      {Icon ? <Icon size={13} strokeWidth={1.75} aria-hidden /> : null}
      {children}
    </p>
  );
}
