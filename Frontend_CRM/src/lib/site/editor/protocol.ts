/** Jak edytor (CRM) rozmawia z podglądem na żywo (iframe) */
import type { Locale } from "@/lib/i18n";
import type {
  SiteModule,
  SiteModuleType,
  SitePageKey,
} from "@/lib/site/layout";
import type { AgencyThemeSettings } from "@/types";

const EDITOR_SOURCE = "site-editor";
export const PREVIEW_SOURCE = "site-preview";

/** Typy danych w DataTransfer przy przeciąganiu (HTML5 drag & drop) */
export const DND_NEW_MODULE = "application/x-site-module";
export const DND_MOVE_MODULE = "application/x-site-module-id";

export type ModuleAction = "up" | "down" | "duplicate" | "toggle" | "remove";

/** Wiadomości z rodzica do iframe */
type EditorToPreviewMessage =
  | {
      source: typeof EDITOR_SOURCE;
      type: "state";
      modules: SiteModule[];
      theme: AgencyThemeSettings;
      selectedId: string | null;
      scrollToSelected: boolean;
      contentLocale: Locale;
    }
  | {
      source: typeof EDITOR_SOURCE;
      type: "drag";
      moduleType: SiteModuleType | null;
    };

/** Wiadomości z iframe do rodzica */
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
  /** Klik w link nawigacji (nagłówek albo stopka) przełącza stronę w edytorze */
  | { source: typeof PREVIEW_SOURCE; type: "navigate"; page: SitePageKey };

// rozbicie typu bez pola `source`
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

/** Wysyła wiadomość z iframe do edytora (tylko ten sam origin) */
export function postToEditor(body: PreviewMessageBody) {
  if (typeof window === "undefined" || window.parent === window) return;
  window.parent.postMessage(
    { ...body, source: PREVIEW_SOURCE },
    window.location.origin,
  );
}

/** Wysyła wiadomość z edytora do iframe */
export function postToPreview(
  frame: HTMLIFrameElement | null,
  body: EditorMessageBody,
) {
  frame?.contentWindow?.postMessage(
    { ...body, source: EDITOR_SOURCE },
    window.location.origin,
  );
}
