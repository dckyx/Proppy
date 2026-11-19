"use client";

/**
 * Element listy z płynnym wejściem, wyjściem i przestawianiem.
 * Używaj wewnątrz <AnimatePresence>, żeby usuwany element znikał z animacją,
 * a pozostałe płynnie zajmowały jego miejsce (layout).
 */

import { motion } from "motion/react";
import type { ReactNode } from "react";

export function AnimatedItem({
  children,
  index = 0,
  className,
}: {
  children: ReactNode;
  /** Kolejność na liście: opóźnia wejście, żeby elementy pojawiały się kaskadowo. */
  index?: number;
  className?: string;
}) {
  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{
        duration: 0.3,
        ease: [0.22, 1, 0.36, 1],
        delay: Math.min(index, 8) * 0.03,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
