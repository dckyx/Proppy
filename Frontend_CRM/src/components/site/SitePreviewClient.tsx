/**
 * Podgląd strony na żywo — uruchamiany w iframe edytora (?edit=1).
 *
 * Co robi:
 *  - odbiera stan (moduły, motyw, zaznaczenie) od edytora przez postMessage,
 *  - pozwala zaznaczyć moduł kliknięciem i edytować teksty bezpośrednio,
 *  - obsługuje przeciąganie (HTML5 drag & drop): zmiana kolejności modułów
 *    oraz upuszczanie nowych modułów z palety edytora,
 *  - blokuje nawigację po linkach; klik w O nas / Kontakt / itd. zgłasza
 *    „navigate”, żeby edytor przełączył stronę.
 *
 * Podgląd NIE zmienia stanu sam — wysyła intencje, a edytor odsyła nowy stan.
 */
"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  GripVertical,
  Trash2,
} from "lucide-react";
import { EditableTextContext } from "@/components/site/EditableText";
import {
  SiteModuleView,
  SiteModulesRenderer,
  type ListingData,
} from "@/components/site/SiteModulesRenderer";
import {
  DND_MOVE_MODULE,
  DND_NEW_MODULE,
  isEditorMessage,
  postToEditor,
  type ModuleAction,
} from "@/lib/site-editor/protocol";
import {
  MODULE_LABELS,
  MODULE_TYPES,
  pageKeyFromPath,
  type SiteModule,
  type SiteModuleType,
} from "@/lib/site-layout";
import { applyThemeToElement } from "@/lib/theme";
import { DEFAULT_LOCALE, useLocale, type Locale } from "@/lib/i18n";
import type { AgencyPublicProfile } from "@/types";

// Położenie strony (iframe czy nie) nie zmienia się w trakcie życia strony.
const noopSubscribe = () => () => {};

type SitePreviewClientProps = ListingData & {
  initialModules: SiteModule[];
  agency: AgencyPublicProfile;
  locale?: Locale;
};

export function SitePreviewClient({
  initialModules,
  agency,
  locale: localeProp,
  ...data
}: SitePreviewClientProps) {
  const { locale: localeFromCtx } = useLocale();
  // Czy strona jest w iframe edytora — na serwerze zawsze false.
  const framed = useSyncExternalStore(
    noopSubscribe,
    () => window.parent !== window,
    () => false,
  );
  // W edytorze język treści przychodzi ze stanu (przełącznik PL/EN).
  const [contentLocale, setContentLocale] = useState<Locale>(
    localeProp ?? localeFromCtx ?? DEFAULT_LOCALE,
  );
  const locale = framed ? contentLocale : (localeProp ?? localeFromCtx);
  const [modules, setModules] = useState<SiteModule[]>(initialModules);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Stan przeciągania
  const [dragActive, setDragActive] = useState(false);
  const [overSlot, setOverSlot] = useState<number | null>(null);
  // Przenoszony moduł: stan do renderu + ref do odczytu w handlerach zdarzeń.
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const draggingIdRef = useRef<string | null>(null);
  const paletteTypeRef = useRef<SiteModuleType | null>(null);

  const resetDrag = useCallback(() => {
    draggingIdRef.current = null;
    paletteTypeRef.current = null;
    setDraggingId(null);
    setDragActive(false);
    setOverSlot(null);
  }, []);

  /* ---------------- komunikacja z edytorem ---------------- */

  useEffect(() => {
    if (!framed) return;

    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      if (event.source !== window.parent) return;
      if (!isEditorMessage(event.data)) return;
      const msg = event.data;

      if (msg.type === "state") {
        setModules(msg.modules);
        setSelectedId(msg.selectedId);
        if (msg.contentLocale) setContentLocale(msg.contentLocale);
        const shell = document.querySelector<HTMLElement>(
          "[data-agency-shell]",
        );
        if (shell) applyThemeToElement(shell, msg.theme);
        if (msg.scrollToSelected && msg.selectedId) {
          scrollModuleIntoView(msg.selectedId);
        }
      } else if (msg.type === "drag") {
        paletteTypeRef.current = msg.moduleType;
        if (msg.moduleType) setDragActive(true);
        else resetDrag();
      }
    }

    window.addEventListener("message", onMessage);
    postToEditor({ type: "ready" });
    return () => window.removeEventListener("message", onMessage);
  }, [framed, resetDrag]);

  /* ---------------- blokada nawigacji + skróty ---------------- */

  useEffect(() => {
    if (!framed) return;

    function onClickCapture(e: MouseEvent) {
      const link = (e.target as HTMLElement | null)?.closest("a");
      if (!link) return;
      e.preventDefault();
      // Klik w link do innej edytowalnej strony → przełącz stronę w edytorze.
      const href = link.getAttribute("href");
      if (!href) return;
      try {
        const url = new URL(href, window.location.origin);
        if (url.origin !== window.location.origin) return;
        const page = pageKeyFromPath(url.pathname);
        if (page) postToEditor({ type: "navigate", page });
      } catch {
        /* nieprawidłowy href — ignoruj */
      }
    }
    function onSubmitCapture(e: Event) {
      e.preventDefault();
    }
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const typing =
        !!target &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
      if (typing) return;

      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      if (mod && key === "z") {
        e.preventDefault();
        postToEditor({ type: "shortcut", key: e.shiftKey ? "redo" : "undo" });
      } else if (mod && key === "y") {
        e.preventDefault();
        postToEditor({ type: "shortcut", key: "redo" });
      } else if (key === "delete" || key === "backspace") {
        e.preventDefault();
        postToEditor({ type: "shortcut", key: "delete" });
      } else if (key === "escape") {
        postToEditor({ type: "select", id: null });
      }
    }
    // Przeciąganie z palety edytora wchodzi do iframe z zewnątrz.
    function onDragEnter(e: DragEvent) {
      const types = Array.from(e.dataTransfer?.types ?? []);
      if (types.includes(DND_NEW_MODULE) || types.includes(DND_MOVE_MODULE)) {
        setDragActive(true);
      }
    }

    document.addEventListener("click", onClickCapture, true);
    document.addEventListener("submit", onSubmitCapture, true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragend", resetDrag);
    window.addEventListener("drop", resetDrag);
    return () => {
      document.removeEventListener("click", onClickCapture, true);
      document.removeEventListener("submit", onSubmitCapture, true);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragend", resetDrag);
      window.removeEventListener("drop", resetDrag);
    };
  }, [framed, resetDrag]);

  /* ---------------- akcje ---------------- */

  const select = useCallback((id: string | null) => {
    setSelectedId(id);
    postToEditor({ type: "select", id });
  }, []);

  const runAction = useCallback((id: string, action: ModuleAction) => {
    postToEditor({ type: "action", id, action });
  }, []);

  /** Upuszczenie w szczelinie `slot` (0 = przed pierwszym modułem). */
  const dropAt = useCallback(
    (slot: number, dataTransfer: DataTransfer | null) => {
      const movedId =
        dataTransfer?.getData(DND_MOVE_MODULE) || draggingIdRef.current;
      if (movedId) {
        postToEditor({ type: "move", id: movedId, toIndex: slot });
      } else {
        const raw =
          dataTransfer?.getData(DND_NEW_MODULE) || paletteTypeRef.current;
        if (raw && MODULE_TYPES.includes(raw as SiteModuleType)) {
          postToEditor({
            type: "insert",
            moduleType: raw as SiteModuleType,
            index: slot,
          });
        }
      }
      resetDrag();
    },
    [resetDrag],
  );

  const textContext = useMemo(
    () => ({
      contentLocale,
      onCommit: (id: string, field: string, value: string, loc: Locale) =>
        postToEditor({ type: "text", id, field, value, locale: loc }),
    }),
    [contentLocale],
  );

  // Poza iframe (ktoś otworzył /?edit=1 bezpośrednio) — zwykła strona.
  if (!framed) {
    return (
      <SiteModulesRenderer
        modules={initialModules}
        agency={agency}
        locale={locale}
        {...data}
      />
    );
  }

  const draggingIndex = modules.findIndex((m) => m.id === draggingId);

  return (
    <EditableTextContext.Provider value={textContext}>
      <div
        className="min-h-[60vh]"
        onClick={(e) => {
          if (e.target === e.currentTarget) select(null);
        }}
      >
        {modules.length === 0 ? (
          <DropSlot
            index={0}
            active
            over={overSlot === 0}
            empty
            onOver={setOverSlot}
            onDrop={dropAt}
          />
        ) : (
          <>
            <DropSlot
              index={0}
              active={dragActive}
              over={overSlot === 0}
              disabled={draggingIndex === 0}
              first
              onOver={setOverSlot}
              onDrop={dropAt}
            />
            {modules.map((mod, i) => (
              <Fragment key={mod.id}>
                <EditableModule
                  module={mod}
                  index={i}
                  total={modules.length}
                  selected={mod.id === selectedId}
                  dragActive={dragActive}
                  agency={agency}
                  data={data}
                  locale={locale}
                  onSelect={select}
                  onAction={runAction}
                  onDragStartModule={(id) => {
                    draggingIdRef.current = id;
                    setDraggingId(id);
                    setDragActive(true);
                  }}
                  onDragEndModule={resetDrag}
                  onOverSlot={setOverSlot}
                  onDropSlot={dropAt}
                />
                <DropSlot
                  index={i + 1}
                  active={dragActive}
                  over={overSlot === i + 1}
                  disabled={draggingIndex === i || draggingIndex === i + 1}
                  last={i === modules.length - 1}
                  onOver={setOverSlot}
                  onDrop={dropAt}
                />
              </Fragment>
            ))}
          </>
        )}
      </div>
    </EditableTextContext.Provider>
  );
}

/** Przewinięcie do modułu tylko wtedy, gdy nie jest widoczny. */
function scrollModuleIntoView(id: string) {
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

/* ------------------------------------------------------------------ */
/* Moduł z ramką edycji                                                */
/* ------------------------------------------------------------------ */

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

function EditableModule({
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

function ToolbarButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="rounded p-1 hover:bg-white/15 disabled:opacity-35 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Szczelina między modułami — miejsce upuszczenia                     */
/* ------------------------------------------------------------------ */

function DropSlot({
  index,
  active,
  over,
  disabled,
  first,
  last,
  empty,
  onOver,
  onDrop,
}: {
  index: number;
  active: boolean;
  over: boolean;
  disabled?: boolean;
  first?: boolean;
  last?: boolean;
  empty?: boolean;
  onOver: (slot: number | null) => void;
  onDrop: (slot: number, dt: DataTransfer | null) => void;
}) {
  // Stała wysokość = odstęp między sekcjami, więc układ nie skacze przy przeciąganiu.
  const height = empty ? "h-64" : first || last ? "h-8" : "h-12";
  return (
    <div
      className={`relative ${height}`}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) onOver(index);
      }}
      onDragLeave={() => onOver(null)}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!disabled) onDrop(index, e.dataTransfer);
      }}
    >
      {empty ? (
        <div
          className={[
            "pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed text-sm transition",
            over
              ? "border-sky-500 bg-sky-500/10 text-sky-700"
              : "border-foreground/15 text-foreground/50",
          ].join(" ")}
        >
          <span className="font-medium">Strona jest pusta</span>
          <span>
            Przeciągnij tutaj moduł z palety po lewej stronie edytora.
          </span>
        </div>
      ) : active && !disabled ? (
        <div
          className={[
            "pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 items-center justify-center transition",
            over ? "h-10" : "h-1",
          ].join(" ")}
        >
          <div
            className={[
              "h-full w-full rounded-md transition",
              over
                ? "border-2 border-dashed border-sky-500 bg-sky-500/10"
                : "bg-sky-400/40",
            ].join(" ")}
          />
          {over ? (
            <span className="absolute rounded bg-sky-600 px-2 py-0.5 text-[11px] font-semibold text-white">
              Upuść tutaj
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
