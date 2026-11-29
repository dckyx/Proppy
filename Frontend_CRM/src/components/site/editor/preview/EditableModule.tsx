/**
 * Moduł w podglądzie edytora: zaznaczanie, przeciąganie i pasek narzędzi.
 */
"use client";

import { useRef } from "react";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  GripVertical,
  Trash2,
} from "lucide-react";
import {
  SiteModuleView,
  type ListingData,
} from "@/components/site/modules/SiteModulesRenderer";
import { DND_MOVE_MODULE, type ModuleAction } from "@/lib/site-editor/protocol";
import { MODULE_LABELS, type SiteModule } from "@/lib/site-layout";
import { type Locale } from "@/lib/i18n";
import type { AgencyPublicProfile } from "@/types";
import { ToolbarButton } from "./PreviewControls";

/** Przewinięcie do modułu tylko wtedy, gdy nie jest widoczny. */
export function scrollModuleIntoView(id: string) {
  requestAnimationFrame(() => {
    const el = document.querySelector<HTMLElement>(
      `[data-module-id="${CSS.escape(id)}"]`,
    );
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const visible = rect.top >= 0 && rect.top < window.innerHeight * 0.8;
    if (!visible) el.scrollIntoView({ behavior: "smooth", block: "center" });
  });
}

/** Mały „chip” zamiast obrazu całego modułu (który przy przeciąganiu zasłaniał stronę). */
function setCompactDragImage(dt: DataTransfer, label: string) {
  const chip = document.createElement("div");
  chip.textContent = label;
  chip.style.cssText =
    "position:fixed;top:-200px;left:-200px;padding:6px 12px;border-radius:8px;" +
    "background:#0284c7;color:#fff;font:600 12px system-ui,sans-serif;" +
    "box-shadow:0 6px 16px rgba(0,0,0,.25);white-space:nowrap;";
  document.body.appendChild(chip);
  dt.setDragImage(chip, 16, 16);
  // Przeglądarka robi zrzut od razu, więc element można usunąć w następnym cyklu.
  setTimeout(() => chip.remove(), 0);
}

export function EditableModule({
  module,
  index,
  total,
  selected,
  dragActive,
  agency,
  data,
  locale,
  onSelect,
  onAction,
  onDragStartModule,
  onDragEndModule,
  onOverSlot,
  onDropSlot,
}: {
  module: SiteModule;
  index: number;
  total: number;
  selected: boolean;
  dragActive: boolean;
  agency: AgencyPublicProfile;
  data: ListingData;
  locale: Locale;
  onSelect: (id: string) => void;
  onAction: (id: string, action: ModuleAction) => void;
  onDragStartModule: (id: string) => void;
  onDragEndModule: () => void;
  onOverSlot: (slot: number | null) => void;
  onDropSlot: (slot: number, dt: DataTransfer | null) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const hidden = module.enabled === false;

  // Nad modułem: górna połowa = wstaw przed, dolna = wstaw za.
  function slotFromEvent(e: React.DragEvent) {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return index;
    return e.clientY < rect.top + rect.height / 2 ? index : index + 1;
  }

  return (
    <div
      ref={ref}
      data-module-id={module.id}
      className="group/module relative"
      onClick={(e) => {
        e.stopPropagation();
        onSelect(module.id);
      }}
      onDragOver={(e) => {
        if (!dragActive) return;
        e.preventDefault();
        onOverSlot(slotFromEvent(e));
      }}
      onDrop={(e) => {
        if (!dragActive) return;
        e.preventDefault();
        e.stopPropagation();
        onDropSlot(slotFromEvent(e), e.dataTransfer);
      }}
    >
      {/* Ramka zaznaczenia / najechania */}
      <div
        aria-hidden
        className={[
          "pointer-events-none absolute -inset-1.5 z-10 rounded-lg transition",
          selected
            ? "ring-2 ring-sky-500"
            : "ring-1 ring-transparent group-hover/module:ring-sky-400/70",
        ].join(" ")}
      />

      {/* Pasek narzędzi modułu */}
      <div
        className={[
          "absolute -top-4 left-2 z-20 flex items-center gap-0.5 rounded-md bg-sky-600 px-1 py-0.5 text-white shadow-md transition",
          selected
            ? "opacity-100"
            : "pointer-events-none opacity-0 group-hover/module:pointer-events-auto group-hover/module:opacity-100",
        ].join(" ")}
        onClick={(e) => e.stopPropagation()}
      >
        <span
          draggable
          role="button"
          tabIndex={-1}
          title="Przeciągnij, aby przenieść"
          aria-label="Przeciągnij, aby przenieść moduł"
          className="cursor-grab rounded p-1 hover:bg-white/15 active:cursor-grabbing"
          onDragStart={(e) => {
            e.dataTransfer.setData(DND_MOVE_MODULE, module.id);
            e.dataTransfer.setData("text/plain", MODULE_LABELS[module.type]);
            e.dataTransfer.effectAllowed = "move";
            setCompactDragImage(e.dataTransfer, MODULE_LABELS[module.type]);
            onDragStartModule(module.id);
          }}
          onDragEnd={onDragEndModule}
        >
          <GripVertical size={14} strokeWidth={2} aria-hidden />
        </span>
        <span className="px-1.5 text-[11px] font-semibold tracking-wide">
          {MODULE_LABELS[module.type]}
        </span>
        <ToolbarButton
          label="W górę"
          disabled={index === 0}
          onClick={() => onAction(module.id, "up")}
        >
          <ArrowUp size={13} strokeWidth={2} aria-hidden />
        </ToolbarButton>
        <ToolbarButton
          label="W dół"
          disabled={index === total - 1}
          onClick={() => onAction(module.id, "down")}
        >
          <ArrowDown size={13} strokeWidth={2} aria-hidden />
        </ToolbarButton>
        <ToolbarButton
          label="Duplikuj"
          onClick={() => onAction(module.id, "duplicate")}
        >
          <Copy size={13} strokeWidth={2} aria-hidden />
        </ToolbarButton>
        <ToolbarButton
          label={hidden ? "Pokaż na stronie" : "Ukryj na stronie"}
          onClick={() => onAction(module.id, "toggle")}
        >
          {hidden ? (
            <EyeOff size={13} strokeWidth={2} aria-hidden />
          ) : (
            <Eye size={13} strokeWidth={2} aria-hidden />
          )}
        </ToolbarButton>
        <ToolbarButton
          label="Usuń"
          onClick={() => onAction(module.id, "remove")}
        >
          <Trash2 size={13} strokeWidth={2} aria-hidden />
        </ToolbarButton>
      </div>

      {hidden ? (
        <span className="absolute right-2 top-2 z-20 rounded bg-foreground/80 px-2 py-0.5 text-[11px] font-medium text-background">
          Ukryty na stronie
        </span>
      ) : null}

      <div className={hidden ? "opacity-40 grayscale" : ""}>
        <SiteModuleView
          module={module}
          agency={agency}
          {...data}
          locale={locale}
          editing
        />
      </div>
    </div>
  );
}
