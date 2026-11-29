/**
 * Wizualny edytor strony WWW biura z podglądem na żywo.
 *
 * Układ (3 kolumny):
 *   [paleta + warstwy] [iframe z prawdziwą stroną ?edit=1] [inspektor]
 *
 * Można przełączać edytowane strony (główna / o nas / kontakt / prywatność).
 * Motyw jest wspólny dla całego serwisu; moduły są per strona.
 *
 * Przepływ danych:
 *   1. Edytor trzyma dokument { pages, theme } w historii (useReducer).
 *   2. Po każdej zmianie wysyła stan bieżącej strony do iframe.
 *   3. Iframe renderuje stronę tym samym rendererem co strona publiczna.
 *   4. "Opublikuj" zapisuje cały site_layout + theme_settings przez API CRM.
 */
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import {
  ExternalLink,
  Loader2,
  Monitor,
  Redo2,
  RefreshCw,
  RotateCcw,
  Save,
  Smartphone,
  Tablet,
  Undo2,
} from "@/components/crm/icons";
import { useToast } from "@/components/crm/ui";
import { getAgencySettings, updateAgencySettings } from "@/lib/crm/agency";
import { normalizeTheme } from "@/lib/site/agency-settings";
import {
  historyReducer,
  initHistory,
  type EditorDoc,
} from "@/lib/site/editor/history";
import {
  isPreviewMessage,
  postToPreview,
  type ModuleAction,
  type PreviewToEditorMessage,
} from "@/lib/site/editor/protocol";
import {
  MAX_MODULES,
  MODULE_LABELS,
  SITE_PAGE_KEYS,
  SITE_PAGE_META,
  createModule,
  defaultSitePages,
  duplicateModule,
  insertModule,
  isModuleAllowed,
  PAGE_MODULE_TYPES,
  moveModuleBy,
  moveModuleToSlot,
  normalizeSiteLayout,
  previewUrlForPage,
  removeModule,
  serializeSiteLayout,
  toggleModule,
  updateModuleProp,
  updateModuleStyle,
  type ModuleStyle,
  type SiteModule,
  type SiteModuleType,
  type SitePageKey,
} from "@/lib/site/layout";
import type { Locale } from "@/lib/i18n";
import { setLocalized } from "@/lib/site/localized";
import type { AgencyThemeSettings } from "@/types";
import {
  EditorInspector,
  IconButton,
  type InspectorTab,
} from "./EditorInspector";
import { LayersList, ModulePalette } from "./EditorPalette";

type Device = "desktop" | "tablet" | "mobile";

const DEVICES: {
  id: Device;
  label: string;
  /** Szerokość „wirtualnego” ekranu, na którym renderuje się strona (px). */
  width: number;
  icon: typeof Monitor;
}[] = [
  { id: "desktop", label: "Komputer", width: 1440, icon: Monitor },
  { id: "tablet", label: "Tablet", width: 820, icon: Tablet },
  { id: "mobile", label: "Telefon", width: 390, icon: Smartphone },
];

const EMPTY_DOC: EditorDoc = {
  pages: defaultSitePages(),
  theme: {},
};

/** Aktualizacja listy modułów jednej strony — bez mutacji pozostałych. */
function mapPageModules(
  doc: EditorDoc,
  page: SitePageKey,
  update: (mods: SiteModule[]) => SiteModule[],
): EditorDoc {
  const next = update(doc.pages[page]);
  if (next === doc.pages[page]) return doc;
  return { ...doc, pages: { ...doc.pages, [page]: next } };
}

export function SiteEditor() {
  const { success, error, info } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [history, dispatch] = useReducer(
    historyReducer,
    EMPTY_DOC,
    initHistory,
  );
  const [savedDoc, setSavedDoc] = useState<EditorDoc>(EMPTY_DOC);

  const [page, setPage] = useState<SitePageKey>("home");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<InspectorTab>("content");
  const [device, setDevice] = useState<Device>("desktop");
  // Podgląd renderuje się na pełnej szerokości ekranu i jest pomniejszany do okna edytora,
  // dzięki czemu widać więcej strony naraz.
  const [stageEl, setStageEl] = useState<HTMLDivElement | null>(null);
  const [stageWidth, setStageWidth] = useState(0);
  useEffect(() => {
    if (!stageEl) return;
    const ro = new ResizeObserver(([entry]) =>
      setStageWidth(entry.contentRect.width),
    );
    ro.observe(stageEl);
    return () => ro.disconnect();
  }, [stageEl]);
  const [previewReady, setPreviewReady] = useState(false);
  const [frameKey, setFrameKey] = useState(0);
  /** Język treści w podglądzie i przy inline-edycji (niezależny od UI). */
  const [contentLocale, setContentLocale] = useState<Locale>("pl");

  const frameRef = useRef<HTMLIFrameElement>(null);
  const scrollOnNextSyncRef = useRef(false);
  // Ref bieżącej strony — handlery wiadomości z iframe (w refie) muszą
  // widzieć aktualny klucz bez odświeżania listenera.
  const pageRef = useRef(page);
  useEffect(() => {
    pageRef.current = page;
  }, [page]);

  const doc = history.present;
  const { pages, theme } = doc;
  const modules = pages[page];
  const selected = modules.find((m) => m.id === selectedId) ?? null;
  const dirty = useMemo(
    () => JSON.stringify(doc) !== JSON.stringify(savedDoc),
    [doc, savedDoc],
  );

  /* ---------------- wczytanie ustawień ---------------- */

  useEffect(() => {
    let cancelled = false;
    getAgencySettings()
      .then((data) => {
        if (cancelled) return;
        const layout = normalizeSiteLayout(data.site_layout, data.name);
        const loaded: EditorDoc = {
          pages: layout.pages,
          theme: normalizeTheme(data.theme_settings),
        };
        dispatch({ type: "reset", doc: loaded });
        setSavedDoc(loaded);
      })
      .catch((e) =>
        error(
          "Błąd",
          e instanceof Error ? e.message : "Nie udało się wczytać strony.",
        ),
      )
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [error]);

  /* ---------------- operacje na dokumencie ---------------- */

  const apply = useCallback(
    (recipe: (d: EditorDoc) => EditorDoc, coalesceKey?: string) => {
      dispatch({ type: "apply", recipe, coalesceKey, now: Date.now() });
    },
    [],
  );

  const selectModule = useCallback((id: string | null, scroll = true) => {
    scrollOnNextSyncRef.current = scroll;
    setSelectedId(id);
    if (id) setTab((t) => (t === "theme" ? "content" : t));
  }, []);

  /** Przełączenie edytowanej strony — przeładowuje iframe na właściwy URL. */
  const switchPage = useCallback((next: SitePageKey) => {
    if (next === pageRef.current) return;
    setPage(next);
    setSelectedId(null);
    setPreviewReady(false);
    setFrameKey((k) => k + 1);
  }, []);

  const addModule = useCallback(
    (type: SiteModuleType, index?: number) => {
      // Strona ofert ma własny zestaw modułów (np. mapa tylko tam).
      if (!isModuleAllowed(pageRef.current, type)) {
        info(
          "Moduł niedostępny",
          `Moduł „${MODULE_LABELS[type]}” nie jest dostępny na tej stronie.`,
        );
        return;
      }
      if (modules.length >= MAX_MODULES) {
        info(
          "Limit modułów",
          `Strona może mieć maksymalnie ${MAX_MODULES} modułów.`,
        );
        return;
      }
      const mod = createModule(type);
      const selectedIndex = modules.findIndex((m) => m.id === selectedId);
      const at =
        index ?? (selectedIndex >= 0 ? selectedIndex + 1 : modules.length);
      apply((d) =>
        mapPageModules(d, pageRef.current, (list) =>
          insertModule(list, mod, at),
        ),
      );
      selectModule(mod.id);
    },
    [apply, info, modules, selectedId, selectModule],
  );

  const runAction = useCallback(
    (id: string, action: ModuleAction) => {
      const currentPage = pageRef.current;
      switch (action) {
        case "up":
        case "down":
          apply((d) =>
            mapPageModules(d, currentPage, (list) =>
              moveModuleBy(list, id, action === "up" ? -1 : 1),
            ),
          );
          scrollOnNextSyncRef.current = true;
          break;
        case "duplicate": {
          const result = duplicateModule(modules, id);
          if (!result.newId) return;
          apply((d) => mapPageModules(d, currentPage, () => result.modules));
          selectModule(result.newId);
          break;
        }
        case "toggle":
          apply((d) =>
            mapPageModules(d, currentPage, (list) => toggleModule(list, id)),
          );
          break;
        case "remove": {
          const mod = modules.find((m) => m.id === id);
          apply((d) =>
            mapPageModules(d, currentPage, (list) => removeModule(list, id)),
          );
          if (selectedId === id) setSelectedId(null);
          if (mod)
            info(
              "Usunięto moduł",
              `${MODULE_LABELS[mod.type]}. Ctrl+Z cofa zmianę.`,
            );
          break;
        }
      }
    },
    [apply, info, modules, selectedId, selectModule],
  );

  const setProp = useCallback(
    (id: string, path: string, value: unknown) => {
      const currentPage = pageRef.current;
      apply(
        (d) =>
          mapPageModules(d, currentPage, (list) =>
            updateModuleProp(list, id, path, value),
          ),
        `prop:${currentPage}:${id}:${path}`,
      );
    },
    [apply],
  );

  const setStyle = useCallback(
    (id: string, patch: Partial<ModuleStyle> | null) => {
      const currentPage = pageRef.current;
      apply((d) =>
        mapPageModules(d, currentPage, (list) =>
          patch
            ? updateModuleStyle(list, id, patch)
            : list.map((m) => (m.id === id ? { ...m, style: {} } : m)),
        ),
      );
    },
    [apply],
  );

  const setTheme = useCallback(
    (patch: Partial<AgencyThemeSettings>, key?: string) => {
      apply((d) => ({ ...d, theme: { ...d.theme, ...patch } }), key);
    },
    [apply],
  );

  const undo = useCallback(() => dispatch({ type: "undo" }), []);
  const redo = useCallback(() => dispatch({ type: "redo" }), []);

  /* ---------------- synchronizacja z podglądem ---------------- */

  useEffect(() => {
    if (!previewReady) return;
    postToPreview(frameRef.current, {
      type: "state",
      modules,
      theme,
      selectedId,
      scrollToSelected: scrollOnNextSyncRef.current,
      contentLocale,
    });
    scrollOnNextSyncRef.current = false;
  }, [previewReady, modules, theme, selectedId, contentLocale]);

  const handleMessageRef = useRef<(msg: PreviewToEditorMessage) => void>(
    () => {},
  );
  useEffect(() => {
    handleMessageRef.current = (msg) => {
      switch (msg.type) {
        case "ready":
          setPreviewReady(true);
          break;
        case "select":
          selectModule(msg.id, false);
          break;
        case "insert":
          addModule(msg.moduleType, msg.index);
          break;
        case "move":
          apply((d) =>
            mapPageModules(d, pageRef.current, (list) =>
              moveModuleToSlot(list, msg.id, msg.toIndex),
            ),
          );
          selectModule(msg.id, false);
          break;
        case "text": {
          // Inline edit zapisuje tylko jedną wersję językową (PL lub EN).
          const list = pages[pageRef.current];
          const mod = list.find((m) => m.id === msg.id);
          const parts = msg.field.split(".");
          let curVal: unknown = mod?.props;
          for (const part of parts) {
            if (curVal && typeof curVal === "object") {
              curVal = (curVal as Record<string, unknown>)[part];
            } else {
              curVal = undefined;
              break;
            }
          }
          setProp(
            msg.id,
            msg.field,
            setLocalized(curVal, msg.locale ?? "pl", msg.value),
          );
          break;
        }
        case "action":
          runAction(msg.id, msg.action);
          break;
        case "shortcut":
          if (msg.key === "undo") undo();
          else if (msg.key === "redo") redo();
          else if (msg.key === "delete" && selectedId)
            runAction(selectedId, "remove");
          break;
        case "navigate":
          switchPage(msg.page);
          break;
      }
    };
  });

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      if (event.source !== frameRef.current?.contentWindow) return;
      if (!isPreviewMessage(event.data)) return;
      handleMessageRef.current(event.data);
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  /* ---------------- skróty klawiszowe ---------------- */

  useEffect(() => {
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
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && key === "y") {
        e.preventDefault();
        redo();
      } else if (key === "escape") {
        setSelectedId(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo]);

  useEffect(() => {
    if (!dirty) return;
    function onBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  /* ---------------- publikacja ---------------- */

  async function publish() {
    setSaving(true);
    try {
      await updateAgencySettings({
        site_layout: serializeSiteLayout(pages),
        theme_settings: theme,
      });
      await fetch("/api/crm/site/revalidate", { method: "POST" }).catch(
        () => undefined,
      );
      setSavedDoc(doc);
      success(
        "Opublikowano",
        "Zmiany są już widoczne na wszystkich stronach biura.",
      );
    } catch (e) {
      error(
        "Błąd zapisu",
        e instanceof Error ? e.message : "Nie udało się zapisać.",
      );
    } finally {
      setSaving(false);
    }
  }

  function discard() {
    apply(() => savedDoc);
    setSelectedId(null);
  }

  /* ---------------- render ---------------- */

  if (loading) {
    return (
      <p
        className="flex items-center gap-2 text-sm text-foreground/50"
        role="status"
      >
        <Loader2
          size={16}
          strokeWidth={1.75}
          aria-hidden
          className="animate-spin"
        />
        Ładowanie edytora…
      </p>
    );
  }

  const virtualWidth = DEVICES.find((d) => d.id === device)?.width ?? 1440;
  const previewScale = stageWidth
    ? Math.min(1, (stageWidth - 24) / virtualWidth)
    : 1;
  const livePath = SITE_PAGE_META[page].path;

  return (
    <div className="flex flex-col gap-3">
      {/* Język treści — podgląd i inline-edycja */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-agency border border-primary/10 bg-background px-3 py-2">
        <p className="text-xs text-foreground/55">
          Treść strony: wersję polską i angielską każdego tekstu ustawiasz
          osobno
        </p>
        <div
          role="group"
          aria-label="Język treści w podglądzie"
          className="inline-flex items-center gap-0.5 rounded-agency border border-primary/15 p-0.5"
        >
          {[
            { code: "pl" as const, label: "PL" },
            { code: "en" as const, label: "ENG" },
          ].map((opt) => {
            const active = contentLocale === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                aria-pressed={active}
                onClick={() => setContentLocale(opt.code)}
                className={[
                  "min-w-[2.5rem] rounded-md px-2.5 py-1 text-xs font-semibold tracking-wide transition",
                  active
                    ? "bg-primary text-background"
                    : "text-foreground/60 hover:bg-primary/5 hover:text-primary",
                ].join(" ")}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Przełącznik stron */}
      <div
        className="flex flex-wrap gap-1 rounded-agency border border-primary/10 bg-background p-1"
        role="tablist"
        aria-label="Edytowana strona"
      >
        {SITE_PAGE_KEYS.map((key) => {
          const meta = SITE_PAGE_META[key];
          const count = pages[key].length;
          const active = page === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              title={meta.description}
              onClick={() => switchPage(key)}
              className={[
                "flex min-w-0 flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 text-sm transition sm:flex-none",
                active
                  ? "bg-primary text-background shadow-sm"
                  : "text-foreground/65 hover:bg-primary/5 hover:text-primary",
              ].join(" ")}
            >
              <span className="truncate font-medium">{meta.label}</span>
              <span
                className={[
                  "hidden rounded-full px-1.5 text-[10px] font-semibold tabular-nums sm:inline",
                  active ? "bg-background/20" : "bg-primary/10 text-primary",
                ].join(" ")}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Pasek narzędzi */}
      <div className="flex flex-wrap items-center gap-2 rounded-agency border border-primary/10 bg-background px-2 py-1.5">
        <IconButton
          label="Cofnij (Ctrl+Z)"
          onClick={undo}
          disabled={history.past.length === 0}
        >
          <Undo2 size={16} strokeWidth={1.75} aria-hidden />
        </IconButton>
        <IconButton
          label="Ponów (Ctrl+Shift+Z)"
          onClick={redo}
          disabled={history.future.length === 0}
        >
          <Redo2 size={16} strokeWidth={1.75} aria-hidden />
        </IconButton>

        <span className="mx-1 h-5 w-px bg-primary/10" aria-hidden />

        <div
          className="flex rounded-md bg-primary/[0.05] p-0.5"
          role="group"
          aria-label="Szerokość podglądu"
        >
          {DEVICES.map((d) => (
            <button
              key={d.id}
              type="button"
              title={d.label}
              aria-label={d.label}
              aria-pressed={device === d.id}
              onClick={() => setDevice(d.id)}
              className={[
                "rounded px-2 py-1 transition",
                device === d.id
                  ? "bg-background text-primary shadow-sm"
                  : "text-foreground/50 hover:text-primary",
              ].join(" ")}
            >
              <d.icon size={15} strokeWidth={1.75} aria-hidden />
            </button>
          ))}
        </div>

        <IconButton
          label="Przeładuj podgląd"
          onClick={() => {
            setPreviewReady(false);
            setFrameKey((k) => k + 1);
          }}
        >
          <RefreshCw size={15} strokeWidth={1.75} aria-hidden />
        </IconButton>
        <a
          href={livePath}
          target="_blank"
          rel="noreferrer"
          title="Otwórz opublikowaną stronę"
          className="rounded-md p-1.5 text-foreground/55 hover:bg-primary/5 hover:text-primary"
        >
          <ExternalLink size={15} strokeWidth={1.75} aria-hidden />
          <span className="sr-only">Otwórz opublikowaną stronę</span>
        </a>

        <div className="ml-auto flex items-center gap-2">
          <span
            className={`hidden items-center gap-1.5 text-xs sm:flex ${dirty ? "text-amber-700" : "text-foreground/45"}`}
            aria-live="polite"
          >
            <span
              className={`h-2 w-2 rounded-full ${dirty ? "bg-amber-500" : "bg-emerald-500"}`}
            />
            {dirty ? "Niezapisane zmiany" : "Wszystko opublikowane"}
          </span>
          <button
            type="button"
            onClick={discard}
            disabled={!dirty || saving}
            className="inline-flex items-center gap-1.5 rounded-agency px-3 py-1.5 text-sm text-foreground/60 hover:bg-primary/5 hover:text-primary disabled:opacity-40"
          >
            <RotateCcw size={14} strokeWidth={1.75} aria-hidden />
            Odrzuć
          </button>
          <button
            type="button"
            onClick={() => void publish()}
            disabled={!dirty || saving}
            className="inline-flex items-center gap-2 rounded-agency bg-primary px-4 py-1.5 text-sm font-medium text-background disabled:opacity-45"
          >
            {saving ? (
              <Loader2
                size={15}
                strokeWidth={1.75}
                aria-hidden
                className="animate-spin"
              />
            ) : (
              <Save size={15} strokeWidth={1.75} aria-hidden />
            )}
            {saving ? "Publikowanie…" : "Opublikuj"}
          </button>
        </div>
      </div>

      <div className="grid gap-3 xl:h-[calc(100dvh-16rem)] xl:min-h-[36rem] xl:grid-cols-[15rem_minmax(0,1fr)_19rem]">
        <aside className="space-y-5 overflow-y-auto rounded-agency border border-primary/10 bg-background p-2.5">
          <ModulePalette
            count={modules.length}
            types={PAGE_MODULE_TYPES[page]}
            onAdd={(type) => addModule(type)}
            onPaletteDrag={(type) =>
              postToPreview(frameRef.current, {
                type: "drag",
                moduleType: type,
              })
            }
          />
          <LayersList
            modules={modules}
            selectedId={selectedId}
            onSelect={(id) => selectModule(id)}
            onToggle={(id) => runAction(id, "toggle")}
            onReorder={(from, to) =>
              apply((d) =>
                mapPageModules(d, pageRef.current, (list) =>
                  moveModuleToSlot(
                    list,
                    list[from].id,
                    from < to ? to + 1 : to,
                  ),
                ),
              )
            }
          />
        </aside>

        <div
          ref={setStageEl}
          className="relative flex min-h-[32rem] justify-center overflow-hidden rounded-agency border border-primary/10 bg-[radial-gradient(circle,rgba(0,0,0,0.07)_1px,transparent_1px)] bg-[length:16px_16px] p-3"
        >
          <span className="pointer-events-none absolute bottom-2 right-3 z-10 rounded bg-background/85 px-1.5 py-0.5 text-[10px] font-medium text-foreground/55 shadow-sm">
            {Math.round(previewScale * 100)}%
          </span>
          <div
            className="relative h-full overflow-hidden rounded-lg bg-white shadow-lg ring-1 ring-black/5 transition-[width] duration-300"
            style={{ width: virtualWidth * previewScale }}
          >
            <iframe
              key={frameKey}
              ref={frameRef}
              src={previewUrlForPage(page)}
              title={`Podgląd: ${SITE_PAGE_META[page].label}`}
              className="border-0"
              style={{
                width: virtualWidth,
                height: `${100 / previewScale}%`,
                transform: `scale(${previewScale})`,
                transformOrigin: "top left",
              }}
            />
            {!previewReady ? (
              <div className="absolute inset-0 flex items-center justify-center gap-2 bg-background/80 text-sm text-foreground/55">
                <Loader2
                  size={16}
                  strokeWidth={1.75}
                  aria-hidden
                  className="animate-spin"
                />
                Ładowanie podglądu…
              </div>
            ) : null}
          </div>
        </div>

        <aside className="overflow-hidden rounded-agency border border-primary/10 bg-background p-2.5">
          <EditorInspector
            tab={tab}
            onTab={setTab}
            selected={selected}
            theme={theme}
            contentLocale={contentLocale}
            onProp={setProp}
            onStyle={setStyle}
            onTheme={setTheme}
            onModuleAction={runAction}
          />
        </aside>
      </div>
    </div>
  );
}
