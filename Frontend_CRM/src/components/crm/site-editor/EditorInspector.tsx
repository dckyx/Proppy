/**
 * Prawy panel edytora: inspektor zaznaczonego modułu i motywu strony.
 *
 * Zakładki:
 *  - Treść: pola tekstowe modułu (generowane z MODULE_FIELDS),
 *  - Styl:  tło, odstępy, wyrównanie, szerokość, ramka,
 *  - Motyw: gotowe palety, własne kolory, czcionki, zaokrąglenia.
 */
"use client";

import {
  Copy,
  MousePointerClick,
  Paintbrush,
  Palette,
  Trash2,
  Type,
} from "@/components/crm/icons";
import type { ModuleAction } from "@/lib/site/editor/protocol";
import {
  MODULE_LABELS,
  type ModuleStyle,
  type SiteModule,
} from "@/lib/site/layout";
import {} from "@/lib/site/site-themes";
import type { Locale } from "@/lib/i18n";
import type { AgencyThemeSettings } from "@/types";
import { MODULE_ICONS } from "./EditorPalette";
import { ContentPanel } from "./inspector/ContentPanel";
import { StylePanel } from "./inspector/StylePanel";
import { ThemePanel } from "./inspector/ThemePanel";
import { IconButton } from "./inspector/controls";

export { IconButton };

export type InspectorTab = "content" | "style" | "theme";

const TABS: { id: InspectorTab; label: string; icon: typeof Type }[] = [
  { id: "content", label: "Treść", icon: Type },
  { id: "style", label: "Styl", icon: Paintbrush },
  { id: "theme", label: "Motyw", icon: Palette },
];

type InspectorProps = {
  tab: InspectorTab;
  onTab: (tab: InspectorTab) => void;
  selected: SiteModule | null;
  theme: AgencyThemeSettings;
  /** Język aktualnie podglądany — podświetlamy odpowiadające pole. */
  contentLocale: Locale;
  onProp: (id: string, path: string, value: unknown) => void;
  onStyle: (id: string, patch: Partial<ModuleStyle> | null) => void;
  onTheme: (patch: Partial<AgencyThemeSettings>, key?: string) => void;
  onModuleAction: (id: string, action: ModuleAction) => void;
};

export function EditorInspector({
  tab,
  onTab,
  selected,
  theme,
  contentLocale,
  onProp,
  onStyle,
  onTheme,
  onModuleAction,
}: InspectorProps) {
  return (
    <div className="flex h-full flex-col">
      <div
        role="tablist"
        className="grid grid-cols-3 gap-1 rounded-agency bg-primary/[0.05] p-1"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => onTab(t.id)}
            className={[
              "flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition",
              tab === t.id
                ? "bg-background text-primary shadow-sm"
                : "text-foreground/55 hover:text-primary",
            ].join(" ")}
          >
            <t.icon size={13} strokeWidth={1.75} aria-hidden />
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
        {tab === "theme" ? (
          <ThemePanel theme={theme} onTheme={onTheme} />
        ) : !selected ? (
          <div className="flex flex-col items-center gap-2 px-4 py-12 text-center text-sm text-foreground/50">
            <MousePointerClick size={22} strokeWidth={1.5} aria-hidden />
            Kliknij moduł na podglądzie albo na liście, aby go edytować.
          </div>
        ) : (
          <>
            <SelectedHeader module={selected} onAction={onModuleAction} />
            {tab === "content" ? (
              <ContentPanel
                module={selected}
                contentLocale={contentLocale}
                onProp={onProp}
              />
            ) : (
              <StylePanel module={selected} onStyle={onStyle} />
            )}
          </>
        )}
      </div>
    </div>
  );
}

function SelectedHeader({
  module,
  onAction,
}: {
  module: SiteModule;
  onAction: (id: string, action: ModuleAction) => void;
}) {
  const Icon = MODULE_ICONS[module.type];
  return (
    <div className="mb-4 flex items-center gap-2 border-b border-primary/10 pb-3">
      <span className="flex h-7 w-7 items-center justify-center rounded-md bg-sky-500/10 text-sky-700">
        <Icon size={15} strokeWidth={1.75} aria-hidden />
      </span>
      <p className="min-w-0 flex-1 truncate text-sm font-semibold text-primary">
        {MODULE_LABELS[module.type]}
      </p>
      <IconButton
        label="Duplikuj"
        onClick={() => onAction(module.id, "duplicate")}
      >
        <Copy size={14} strokeWidth={1.75} aria-hidden />
      </IconButton>
      <IconButton
        label="Usuń"
        danger
        onClick={() => onAction(module.id, "remove")}
      >
        <Trash2 size={14} strokeWidth={1.75} aria-hidden />
      </IconButton>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Treść                                                               */
/* ------------------------------------------------------------------ */
