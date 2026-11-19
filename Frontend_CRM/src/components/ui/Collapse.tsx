"use client";

/**
 * Płynne zwijanie i rozwijanie bloku (wysokość + przezroczystość).
 *
 * Używane w AnimatePresence tam, gdzie jeden blok zastępuje drugi (mapa i
 * wyszukiwanie klasyczne): stary się zwija, nowy rozwija, więc treść pod
 * spodem przesuwa się płynnie zamiast skakać. Po rozwinięciu overflow wraca
 * do `visible`, żeby nie ucinać cieni i obwódek fokusa.
 */

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

const EASE = [0.22, 1, 0.36, 1] as const;

export function Collapse({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const height = { duration: reduce ? 0 : 0.42, ease: EASE };
  const fade = { duration: reduce ? 0 : 0.26, ease: EASE };

  return (
    <motion.div
      className={className}
      initial={{ height: 0, opacity: 0, overflow: "hidden" }}
      animate={{
        height: "auto",
        opacity: 1,
        transition: { height, opacity: { ...fade, delay: reduce ? 0 : 0.08 } },
        transitionEnd: { overflow: "visible" },
      }}
      exit={{
        height: 0,
        opacity: 0,
        overflow: "hidden",
        transition: { height, opacity: fade },
      }}
    >
      {children}
    </motion.div>
  );
}
