"use client";

import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useScroll,
} from "motion/react";
import { useRef, useState } from "react";
import { Bleed } from "./Bleed";

type Item = { title: string; body: string; src: string };
type Props = { t: { eyebrow: string; title: string; items: Item[] } };

/** Sekcja przypięta do ekranu: przewijanie zmienia opis i zrzut ekranu (jak sekcje produktowe apple.com). */
export function Story({ t }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end end"],
  });
  const [active, setActive] = useState(0);
  const n = t.items.length;

  useMotionValueEvent(scrollYProgress, "change", (v) => {
    setActive(Math.min(n - 1, Math.max(0, Math.floor(v * n))));
  });

  return (
    <Bleed className="bg-white dark:bg-[#0a0a0a]">
      <div ref={ref} style={{ height: `${n * 90 + 40}vh` }}>
        <div className="sticky top-0 flex h-screen items-center">
          <div className="mx-auto grid w-full max-w-5xl items-center gap-8 px-4 pt-16 sm:px-6 lg:grid-cols-[0.85fr_1.15fr] lg:gap-14">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#c45c26]">
                {t.eyebrow}
              </p>
              <h2 className="mt-3 font-[family-name:var(--font-saas-display)] text-3xl font-semibold tracking-tight text-stone-900 sm:text-5xl dark:text-stone-50">
                {t.title}
              </h2>
              <div className="relative mt-8 min-h-[150px]">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={active}
                    initial={{ opacity: 0, y: 24 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -24 }}
                    transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <h3 className="text-xl font-semibold text-[#1e3a5f] dark:text-[#9ec5e8]">
                      {t.items[active].title}
                    </h3>
                    <p className="mt-3 max-w-md text-base leading-relaxed text-stone-500 dark:text-stone-400">
                      {t.items[active].body}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>
              <div className="mt-6 flex gap-2" aria-hidden>
                {t.items.map((_, i) => (
                  <span
                    key={i}
                    className={`h-1.5 rounded-full transition-all duration-500 ${
                      i === active
                        ? "w-10 bg-[#c45c26]"
                        : "w-3 bg-stone-300 dark:bg-stone-700"
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="relative aspect-[16/10] overflow-hidden rounded-3xl bg-stone-200 shadow-2xl ring-1 ring-black/10 dark:bg-stone-800 dark:ring-white/10">
              {t.items.map((it, i) => (
                <motion.div
                  key={it.src + i}
                  className="absolute inset-0"
                  animate={{
                    opacity: i === active ? 1 : 0,
                    scale: i === active ? 1 : i < active ? 1.08 : 0.94,
                    y: i === active ? 0 : i < active ? -30 : 30,
                  }}
                  transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={it.src}
                    alt=""
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Bleed>
  );
}
