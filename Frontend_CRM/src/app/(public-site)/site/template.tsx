"use client";

import { MotionConfig, motion } from "motion/react";

/**
 * Szablon stron wizytówki: remount przy każdej zmianie podstrony.
 * Treść wchodzi płynnie (zanik + lekkie przesunięcie), a nagłówek i stopka
 * z layoutu zostają na miejscu. Użytkownicy z ograniczeniem ruchu w systemie
 * dostają treść bez animacji (MotionConfig).
 */
export default function SiteTemplate({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      >
        {children}
      </motion.div>
    </MotionConfig>
  );
}
