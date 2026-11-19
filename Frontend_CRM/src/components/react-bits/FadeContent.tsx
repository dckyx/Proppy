"use client";

import { motion, type HTMLMotionProps } from "motion/react";
import type { ReactNode } from "react";

type FadeContentProps = {
  children: ReactNode;
  blur?: boolean;
  duration?: number;
  delay?: number;
  className?: string;
} & Omit<HTMLMotionProps<"div">, "children">;

/** Wejście z fade (Motion, w stylu React Bits). */
export default function FadeContent({
  children,
  blur = false,
  duration = 0.55,
  delay = 0,
  className = "",
  ...props
}: FadeContentProps) {
  return (
    <motion.div
      initial={{
        opacity: 0,
        y: 14,
        filter: blur ? "blur(8px)" : "blur(0px)",
      }}
      animate={{
        opacity: 1,
        y: 0,
        filter: "blur(0px)",
      }}
      transition={{ duration, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}
