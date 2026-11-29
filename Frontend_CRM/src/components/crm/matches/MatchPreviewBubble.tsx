/**
 * Szybki podgląd oferty — chmurka przy nazwie nieruchomości (nie pełny panel).
 */
"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { portalRoot } from "@/lib/platform/portal-root";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import type { CrmMatch } from "@/lib/crm/clients";
import {
  comparePropertyType,
  compareToRange,
  formatAreaRange,
  formatBudget,
  type MatchFit,
} from "@/lib/crm/match-compare";
import { formatPrice, PROPERTY_TYPE_LABELS } from "@/lib/crm/property-labels";
import { Photo } from "@/components/ui/Photo";
import type { PropertyType } from "@/types";

export type MatchPreviewAnchor = {
  match: CrmMatch;
  /** Prostokąt klikniętego tekstu (getBoundingClientRect). */
  rect: DOMRect;
};

type MatchPreviewBubbleProps = {
  preview: MatchPreviewAnchor | null;
  onClose: () => void;
};

const BUBBLE_W = 288;

function valueClass(fit: MatchFit): string {
  if (fit === "warn") {
    return "rounded px-1 py-0.5 bg-amber-500/20 text-amber-950 dark:bg-amber-400/25 dark:text-amber-100";
  }
  if (fit === "bad") {
    return "rounded px-1 py-0.5 bg-red-500/20 text-red-950 dark:bg-red-400/25 dark:text-red-100";
  }
  return "";
}

function Line({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex justify-between gap-3 text-xs leading-snug">
      <span className="text-foreground/45">{label}</span>
      <span className="text-right font-medium tabular-nums text-foreground">
        {children}
      </span>
    </div>
  );
}

function placeBubble(
  rect: DOMRect,
  height: number,
): { top: number; left: number } {
  const gap = 8;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  // Preferuj pod tekstem, wyrównane do lewej krawędzi linku.
  let left = rect.left;
  let top = rect.bottom + gap;

  if (left + BUBBLE_W > vw - 8) left = vw - BUBBLE_W - 8;
  if (left < 8) left = 8;

  // Jeśli nie mieści się na dole — nad tekstem.
  if (top + height > vh - 8 && rect.top - gap - height > 8) {
    top = rect.top - gap - height;
  } else if (top + height > vh - 8) {
    top = Math.max(8, vh - height - 8);
  }

  return { top, left };
}

function BubbleContent({ match }: { match: CrmMatch }) {
  const typeFit = comparePropertyType(
    match.property_type,
    match.req_property_type,
  );
  const priceFit = compareToRange(
    match.property_price,
    match.req_price_min,
    match.req_price_max,
  );
  const areaFit = compareToRange(
    match.property_area,
    match.req_area_min,
    match.req_area_max,
  );
  const typeLabel = match.property_type
    ? (PROPERTY_TYPE_LABELS[match.property_type as PropertyType] ??
      match.property_type)
    : "-";

  return (
    <div className="space-y-2.5 p-3">
      {match.property_image_url ? (
        <Photo
          src={match.property_image_url}
          className="h-24 w-full rounded-md object-cover"
        />
      ) : null}

      <div>
        <p className="text-[10px] font-medium uppercase tracking-wide text-foreground/40">
          Klient · {match.score}%
        </p>
        <div className="mt-1.5 space-y-1">
          <Line label="Budżet">
            {formatBudget(
              match.req_price_min,
              match.req_price_max,
              formatPrice,
            )}
          </Line>
          <Line label="Metraż">
            {formatAreaRange(match.req_area_min, match.req_area_max)}
          </Line>
        </div>
      </div>

      <div className="border-t border-primary/10 pt-2">
        <p className="text-[10px] font-medium uppercase tracking-wide text-foreground/40">
          Oferta
        </p>
        <div className="mt-1.5 space-y-1">
          <Line label="Cena">
            <span className={valueClass(priceFit)}>
              {match.property_price != null
                ? formatPrice(match.property_price)
                : "-"}
            </span>
          </Line>
          <Line label="Metraż">
            <span className={valueClass(areaFit)}>
              {match.property_area != null ? `${match.property_area} m²` : "-"}
            </span>
          </Line>
          <Line label="Typ">
            <span className={valueClass(typeFit)}>{typeLabel}</span>
          </Line>
          <Line label="Miasto">{match.property_city ?? "-"}</Line>
        </div>
      </div>

      <Link
        href={`/crm/properties/${match.property}`}
        className="block rounded-md bg-primary px-2.5 py-1.5 text-center text-xs font-medium text-background hover:opacity-90"
      >
        Oferta w CRM
      </Link>
    </div>
  );
}

export function MatchPreviewBubble({
  preview,
  onClose,
}: MatchPreviewBubbleProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    if (!preview || !ref.current) {
      setPos(null);
      return;
    }
    const h = ref.current.offsetHeight || 280;
    setPos(placeBubble(preview.rect, h));
  }, [preview]);

  useEffect(() => {
    if (!preview) return;

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    function onPointer(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    function onScroll() {
      onClose();
    }

    document.addEventListener("keydown", onKey);
    // capture: zamknij przy kliknięciu poza (po otwarciu)
    const t = window.setTimeout(() => {
      document.addEventListener("mousedown", onPointer);
    }, 0);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onClose);

    return () => {
      window.clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onClose);
    };
  }, [preview, onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {preview ? (
        <motion.div
          key={preview.match.id}
          ref={ref}
          role="dialog"
          aria-label={preview.match.property_title}
          initial={{ opacity: 0, scale: 0.94, y: -4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: -2 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          style={{
            position: "fixed",
            top: pos?.top ?? preview.rect.bottom + 8,
            left: pos?.left ?? preview.rect.left,
            width: BUBBLE_W,
            transformOrigin: "top left",
            visibility: pos ? "visible" : "hidden",
          }}
          className="z-[80] overflow-hidden rounded-lg border border-primary/15 bg-background shadow-lg"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <BubbleContent match={preview.match} />
        </motion.div>
      ) : null}
    </AnimatePresence>,
    portalRoot(),
  );
}
