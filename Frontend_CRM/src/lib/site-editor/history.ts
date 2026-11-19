/**
 * Historia zmian edytora strony (cofnij / ponów).
 *
 * Dokument = wszystkie strony (moduły per page) + motyw. Cofnięcie działa
 * też między stronami i dla kolorów. Szybkie serie tego samego pola
 * (pisanie / suwak koloru) są łączone w jeden krok historii.
 */
import type { SitePages } from "@/lib/site-layout";
import type { AgencyThemeSettings } from "@/types";

export type EditorDoc = {
  pages: SitePages;
  theme: AgencyThemeSettings;
};

type HistoryState = {
  past: EditorDoc[];
  present: EditorDoc;
  future: EditorDoc[];
  lastKey: string | null;
  lastAt: number;
};

type HistoryAction =
  | { type: "reset"; doc: EditorDoc }
  | {
      type: "apply";
      recipe: (doc: EditorDoc) => EditorDoc;
      coalesceKey?: string;
      now: number;
    }
  | { type: "undo" }
  | { type: "redo" };

const HISTORY_LIMIT = 60;
const COALESCE_MS = 800;

export function initHistory(doc: EditorDoc): HistoryState {
  return { past: [], present: doc, future: [], lastKey: null, lastAt: 0 };
}

export function historyReducer(
  state: HistoryState,
  action: HistoryAction,
): HistoryState {
  switch (action.type) {
    case "reset":
      return initHistory(action.doc);

    case "apply": {
      const next = action.recipe(state.present);
      if (next === state.present) return state;

      const coalesce =
        !!action.coalesceKey &&
        action.coalesceKey === state.lastKey &&
        action.now - state.lastAt < COALESCE_MS;

      return {
        past: coalesce
          ? state.past
          : [...state.past, state.present].slice(-HISTORY_LIMIT),
        present: next,
        future: [],
        lastKey: action.coalesceKey ?? null,
        lastAt: action.now,
      };
    }

    case "undo": {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      return {
        past: state.past.slice(0, -1),
        present: previous,
        future: [state.present, ...state.future],
        lastKey: null,
        lastAt: 0,
      };
    }

    case "redo": {
      if (state.future.length === 0) return state;
      const [next, ...rest] = state.future;
      return {
        past: [...state.past, state.present],
        present: next,
        future: rest,
        lastKey: null,
        lastAt: 0,
      };
    }
  }
}
