/**
 * Nakładka na mapę: dopóki użytkownik jej nie kliknie, blokuje interakcję (przewijanie
 * strony nie „wpada” w mapę, nie przesuwa się pinezka przez przypadek). Po opuszczeniu
 * mapy blokada wraca. Wspólna dla strony biura i panelu CRM.
 */
"use client";

import { MousePointerClick } from "lucide-react";
import { useState, type ReactNode } from "react";

export function MapClickLock({
  hint,
  children,
  className = "",
}: {
  hint: string;
  children: ReactNode;
  className?: string;
}) {
  const [active, setActive] = useState(false);

  return (
    <div
      className={["relative isolate overflow-hidden", className].join(" ")}
      onMouseLeave={() => setActive(false)}
    >
      {children}
      {!active ? (
        <button
          type="button"
          onClick={() => setActive(true)}
          aria-label={hint}
          className="absolute inset-0 z-[1000] flex items-end justify-center bg-black/0 pb-4 transition-colors hover:bg-black/10 focus-visible:bg-black/10"
        >
          <span className="inline-flex items-center gap-2 rounded-full bg-background/95 px-4 py-2 text-sm font-medium text-foreground shadow-lg ring-1 ring-primary/10">
            <MousePointerClick className="h-4 w-4 text-primary" />
            {hint}
          </span>
        </button>
      ) : null}
    </div>
  );
}
