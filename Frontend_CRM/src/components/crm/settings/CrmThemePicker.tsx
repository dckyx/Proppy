"use client";

/**
 * Wybór motywu panelu CRM: akcent koloru + jasny/ciemny.
 * Ikony: Lucide (Palette, Sun, Moon).
 */

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Moon, Palette, Sun } from "@/components/crm/icons";
import { CRM_ACCENTS, accentColorForMode } from "@/lib/crm/theme";
import { useCrmTheme } from "@/lib/crm/theme-provider";

const ease = [0.22, 1, 0.36, 1] as const;

export function CrmThemePicker() {
  const { mode, accent, setMode, setAccent } = useCrmTheme();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointer(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <motion.button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Motyw panelu"
        title="Motyw panelu"
        whileTap={{ scale: 0.94 }}
        className="flex h-9 w-9 items-center justify-center rounded-agency border border-primary/15 text-foreground/65 transition-colors hover:bg-primary/5 hover:text-primary"
      >
        <motion.span
          animate={{ rotate: open ? 12 : 0 }}
          transition={{ duration: 0.25, ease }}
          className="flex"
        >
          <Palette size={16} strokeWidth={1.75} aria-hidden />
        </motion.span>
      </motion.button>

      <AnimatePresence>
        {open ? (
          <motion.div
            role="dialog"
            aria-label="Ustawienia motywu"
            initial={{ opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.96 }}
            transition={{ duration: 0.22, ease }}
            className="absolute right-0 top-full z-50 mt-2 flex origin-top-right items-center gap-2 rounded-agency border border-primary/10 bg-background p-2 shadow-lg"
          >
            <div className="flex items-center gap-1">
              {CRM_ACCENTS.map((pack, index) => {
                const selected = accent === pack.id;
                const swatch = accentColorForMode(pack, mode);
                return (
                  <motion.button
                    key={pack.id}
                    type="button"
                    title={pack.label}
                    aria-label={pack.label}
                    aria-pressed={selected}
                    onClick={() => setAccent(pack.id)}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      delay: 0.04 + index * 0.03,
                      duration: 0.2,
                      ease,
                    }}
                    whileHover={{ scale: 1.08 }}
                    whileTap={{ scale: 0.92 }}
                    className={[
                      "flex h-8 w-8 items-center justify-center rounded-agency",
                      selected
                        ? "ring-1 ring-foreground/25"
                        : "hover:bg-foreground/5",
                    ].join(" ")}
                  >
                    <motion.span
                      className="h-4 w-4 rounded-full ring-1 ring-black/10 dark:ring-white/20"
                      style={{ background: swatch }}
                      animate={{
                        scale: selected ? 1.15 : 1,
                        backgroundColor: swatch,
                      }}
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 24,
                      }}
                    />
                  </motion.button>
                );
              })}
            </div>

            <motion.span
              initial={{ opacity: 0, scaleY: 0.5 }}
              animate={{ opacity: 1, scaleY: 1 }}
              transition={{ delay: 0.16, duration: 0.18 }}
              className="h-6 w-px origin-center bg-primary/10"
              aria-hidden
            />

            <motion.button
              type="button"
              onClick={() => setMode(mode === "light" ? "dark" : "light")}
              aria-label={
                mode === "light" ? "Włącz ciemny motyw" : "Włącz jasny motyw"
              }
              title={mode === "light" ? "Ciemny" : "Jasny"}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2, duration: 0.2, ease }}
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.92 }}
              className="flex h-8 w-8 items-center justify-center rounded-agency text-foreground/65 hover:bg-primary/5 hover:text-primary"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={mode}
                  initial={{ opacity: 0, rotate: -40, scale: 0.7 }}
                  animate={{ opacity: 1, rotate: 0, scale: 1 }}
                  exit={{ opacity: 0, rotate: 40, scale: 0.7 }}
                  transition={{ duration: 0.2, ease }}
                  className="flex"
                >
                  {mode === "light" ? (
                    <Moon size={16} strokeWidth={1.75} aria-hidden />
                  ) : (
                    <Sun size={16} strokeWidth={1.75} aria-hidden />
                  )}
                </motion.span>
              </AnimatePresence>
            </motion.button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
