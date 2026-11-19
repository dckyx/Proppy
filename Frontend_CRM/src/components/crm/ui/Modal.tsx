/**
 * Okno dialogowe na tle przyciemnionej strony. Escape lub klik w tło zamyka.
 */
"use client";

import { useEffect, useId, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { portalRoot } from "@/lib/portal-root";
import { motion } from "motion/react";
import { X } from "@/components/crm/icons";

type ModalProps = {
  title: string;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: "md" | "lg";
};

export function Modal({
  title,
  subtitle,
  onClose,
  children,
  footer,
  size = "md",
}: ModalProps) {
  const titleId = useId();

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  // Portal: przodek z `transform` (np. animowana karta) zamknąłby `fixed` w sobie.
  return createPortal(
    // Przewija się całe tło, nie treść okna — inaczej listy podpowiedzi byłyby przycinane.
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="fixed inset-0 z-50 overflow-y-auto bg-black/35"
    >
      <div
        className="flex min-h-full items-end justify-center p-4 sm:items-center"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.98 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className={[
            "w-full rounded-agency border border-primary/10 bg-background shadow-xl",
            size === "lg" ? "max-w-2xl" : "max-w-lg",
          ].join(" ")}
        >
          <div className="flex items-start justify-between gap-3 border-b border-primary/8 px-5 py-4">
            <div className="min-w-0">
              <h2
                id={titleId}
                className="font-heading text-lg font-semibold text-primary"
              >
                {title}
              </h2>
              {subtitle ? (
                <div className="mt-0.5 text-xs text-foreground/55">
                  {subtitle}
                </div>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Zamknij"
              className="rounded-md p-1 text-foreground/45 transition hover:bg-foreground/8 hover:text-foreground"
            >
              <X size={18} strokeWidth={1.75} aria-hidden />
            </button>
          </div>
          <div className="space-y-4 px-5 py-4">{children}</div>
          {footer ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-primary/8 px-5 py-3">
              {footer}
            </div>
          ) : null}
        </motion.div>
      </div>
    </motion.div>,
    portalRoot(),
  );
}
