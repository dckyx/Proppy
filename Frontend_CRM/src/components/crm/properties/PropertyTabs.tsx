"use client";

/** Zakładki karty oferty i klienta: jedna sekcja naraz, aktywna zapisana w adresie (#hash). */

import { useCallback, useEffect, useState, type ReactNode } from "react";

export type PropertyTab = { id: string; label: string };

/** Aktywna zakładka z zachowaniem w #hash; nieznany hash wraca do pierwszej. */
export function usePropertyTab(tabs: PropertyTab[]) {
  const first = tabs[0]?.id ?? "";
  const [tab, setTabState] = useState(first);

  useEffect(() => {
    const read = () => {
      const hash = window.location.hash.replace(/^#/, "");
      if (hash) setTabState(hash);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  const setTab = useCallback((id: string) => {
    setTabState(id);
    window.history.replaceState(null, "", `#${id}`);
  }, []);

  const active = tabs.some((t) => t.id === tab) ? tab : first;
  return [active, setTab] as const;
}

type Props = {
  tabs: PropertyTab[];
  active: string;
  onChange: (id: string) => void;
  /** Element po prawej stronie belki (np. znacznik statusu z rozwijanym menu). */
  trailing?: ReactNode;
  /** Pod belką jest przyklejony panel — belka traci dolne zaokrąglenie. */
  attached?: boolean;
  /** Opis belki dla czytników ekranu (domyślnie dla karty oferty). */
  ariaLabel?: string;
};

export function PropertyTabs({
  tabs,
  active,
  onChange,
  trailing,
  attached,
  ariaLabel = "Sekcje oferty",
}: Props) {
  return (
    <div
      className={[
        "mb-0 flex items-center gap-2 border border-primary/10 bg-background px-2 py-2 shadow-sm",
        attached ? "rounded-t-agency" : "rounded-agency",
      ].join(" ")}
    >
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="flex min-w-0 flex-1 gap-1 overflow-x-auto"
      >
        {tabs.map((t) => {
          const isActive = t.id === active;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={isActive}
              aria-controls={`panel-${t.id}`}
              onClick={() => onChange(t.id)}
              className={[
                "inline-flex shrink-0 rounded-md px-3.5 py-1.5 text-sm font-medium transition",
                isActive
                  ? "bg-primary text-background shadow-sm"
                  : "text-foreground/65 hover:bg-primary/8 hover:text-primary",
              ].join(" ")}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      {trailing}
    </div>
  );
}
