/**
 * Protokół komunikacji edytor (CRM) ⇄ podgląd na żywo (iframe).
 *
 * Obie strony działają na tej samej domenie biura (np. biuro-a.localhost),
 * więc używamy window.postMessage i sprawdzamy origin + pole `source`.
 *
 * Zasada: edytor (rodzic) jest jedynym źródłem prawdy. Podgląd tylko
 * wyświetla stan i zgłasza intencje użytkownika (zaznacz, przenieś, edytuj).
 */
import type { Locale } from "@/lib/i18n";
import type {
  SiteModule,
  SiteModuleType,
  SitePageKey,
} from "@/lib/site/layout";
import type { AgencyThemeSettings } from "@/types";

const EDITOR_SOURCE = "site-editor";
export const PREVIEW_SOURCE = "site-preview";

/** Typy danych w DataTransfer przy przeciąganiu (HTML5 drag & drop). */
export const DND_NEW_MODULE = "application/x-site-module";
export const DND_MOVE_MODULE = "application/x-site-module-id";

export type ModuleAction = "up" | "down" | "duplicate" | "toggle" | "remove";

/** Wiadomości rodzic → iframe. */
type EditorToPreviewMessage =
  | {
      source: typeof EDITOR_SOURCE;
      type: "state";
      modules: SiteModule[];
      theme: AgencyThemeSettings;
      selectedId: string | null;
      /** true, gdy zaznaczenie zmieniono w edytorze — podgląd przewija do modułu. */
      scrollToSelected: boolean;
      /** Język treści w podglądzie (PL/EN) — niezależny od cookie UI. */
      contentLocale: Locale;
    }
  | {
      source: typeof EDITOR_SOURCE;
      type: "drag";
      /** Typ przeciąganego modułu z palety (null = koniec przeciągania). */
      moduleType: SiteModuleType | null;
    };

/** Wiadomości iframe → rodzic. */
export type PreviewToEditorMessage =
  | { source: typeof PREVIEW_SOURCE; type: "ready" }
  | { source: typeof PREVIEW_SOURCE; type: "select"; id: string | null }
  | {
      source: typeof PREVIEW_SOURCE;
      type: "insert";
      moduleType: SiteModuleType;
      index: number;
    }
  | { source: typeof PREVIEW_SOURCE; type: "move"; id: string; toIndex: number }
  | {
      source: typeof PREVIEW_SOURCE;
      type: "text";
      id: string;
      field: string;
      value: string;
      /** Wersja językowa zapisywanego tekstu. */
      locale: Locale;
    }
  | {
      source: typeof PREVIEW_SOURCE;
      type: "action";
      id: string;
      action: ModuleAction;
    }
  | {
      source: typeof PREVIEW_SOURCE;
      type: "shortcut";
      key: "undo" | "redo" | "delete";
    }
  /** Klik w link nawigacji (header/footer) → przełącz stronę w edytorze. */
  | { source: typeof PREVIEW_SOURCE; type: "navigate"; page: SitePageKey };

// Rozkład unii bez pola `source` — wygodniejsze wywołania post*().
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

type PreviewMessageBody = DistributiveOmit<PreviewToEditorMessage, "source">;
type EditorMessageBody = DistributiveOmit<EditorToPreviewMessage, "source">;

function hasSource(data: unknown, source: string): boolean {
  return (
    !!data &&
    typeof data === "object" &&
    (data as { source?: unknown }).source === source &&
    typeof (data as { type?: unknown }).type === "string"
  );
}

export function isPreviewMessage(
  data: unknown,
): data is PreviewToEditorMessage {
  return hasSource(data, PREVIEW_SOURCE);
}

export function isEditorMessage(data: unknown): data is EditorToPreviewMessage {
  return hasSource(data, EDITOR_SOURCE);
}

/** Wysłanie wiadomości z iframe do edytora (tylko ten sam origin). */
export function postToEditor(body: PreviewMessageBody) {
  if (typeof window === "undefined" || window.parent === window) return;
  window.parent.postMessage(
    { ...body, source: PREVIEW_SOURCE },
    window.location.origin,
  );
}

/** Wysłanie wiadomości z edytora do iframe. */
export function postToPreview(
  frame: HTMLIFrameElement | null,
  body: EditorMessageBody,
) {
  frame?.contentWindow?.postMessage(
    { ...body, source: EDITOR_SOURCE },
    window.location.origin,
  );
}
