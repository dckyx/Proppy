/**
 * Podgląd strony w edytorze (iframe) z edycją na miejscu.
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
import { EditableTextContext } from "@/components/site/editor/EditableText";
import {
  SiteModulesRenderer,
  type ListingData,
} from "@/components/site/modules/SiteModulesRenderer";
import {
  DND_MOVE_MODULE,
  DND_NEW_MODULE,
  isEditorMessage,
  postToEditor,
  type ModuleAction,
} from "@/lib/site/editor/protocol";
import {
  MODULE_TYPES,
  pageKeyFromPath,
  type SiteModule,
  type SiteModuleType,
} from "@/lib/site/layout";
import { applyThemeToElement } from "@/lib/site/theme";
import { DEFAULT_LOCALE, useLocale, type Locale } from "@/lib/i18n";
import type { AgencyPublicProfile } from "@/types";
import { EditableModule, scrollModuleIntoView } from "./preview/EditableModule";
import { DropSlot } from "./preview/PreviewControls";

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
