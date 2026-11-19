/**
 * Mapa osadzona na stronie oferty. Dopóki użytkownik jej nie kliknie, nakładka blokuje
 * interakcję (przewijanie strony nie „wpada” w mapę); po opuszczeniu mapy blokada wraca.
 */
"use client";

import { MousePointerClick } from "lucide-react";
import { useState } from "react";

export function LockedMap({
  src,
  title,
  hint,
}: {
  src: string;
  title: string;
  hint: string;
}) {
  const [active, setActive] = useState(false);

  return (
    <div
      className="relative overflow-hidden rounded-agency border border-primary/10"
      onMouseLeave={() => setActive(false)}
    >
      <iframe title={title} src={src} className="h-64 w-full" loading="lazy" />
      {!active ? (
        <button
          type="button"
          onClick={() => setActive(true)}
          aria-label={hint}
          className="absolute inset-0 flex items-end justify-center bg-black/0 pb-4 transition-colors hover:bg-black/10 focus-visible:bg-black/10"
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
