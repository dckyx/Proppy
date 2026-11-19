"use client";

import {
  motion,
  useScroll,
  useTransform,
  type MotionValue,
} from "motion/react";
import { useRef } from "react";
import { Bleed } from "./Bleed";

function Word({
  word,
  range,
  p,
}: {
  word: string;
  range: [number, number];
  p: MotionValue<number>;
}) {
  const opacity = useTransform(p, range, [0.15, 1]);
  return (
    <motion.span style={{ opacity }} className="mr-[0.28em] inline-block">
      {word}
    </motion.span>
  );
}

/** Duże hasło, które „zapala się” słowo po słowie podczas przewijania. */
export function Statement({ text }: { text: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end end"],
  });
  const words = text.split(" ");

  return (
    <Bleed className="bg-white dark:bg-[#0a0a0a]">
      <div ref={ref} className="h-[240vh]">
        <div className="sticky top-0 flex h-screen items-center">
          <p className="mx-auto max-w-4xl px-6 font-[family-name:var(--font-saas-display)] text-4xl font-semibold leading-[1.1] tracking-tight text-[#1e3a5f] sm:text-6xl dark:text-[#9ec5e8]">
            {words.map((w, i) => (
              <Word
                key={`${w}-${i}`}
                word={w}
                p={scrollYProgress}
                range={[
                  (i / words.length) * 0.7,
                  ((i + 1) / words.length) * 0.7 + 0.05,
                ]}
              />
            ))}
          </p>
        </div>
      </div>
    </Bleed>
  );
}
