"use client";

import { motion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import { Bleed } from "./Bleed";

type Props = {
  t: { title: string; items: { caption: string; src: string }[] };
};

/** Pionowe przewijanie przesuwa karty poziomo. */
export function Gallery({ t }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end end"],
  });
  const x = useTransform(
    scrollYProgress,
    [0, 1],
    ["4vw", `-${(t.items.length - 1) * 38}vw`],
  );
  const titleOpacity = useTransform(scrollYProgress, [0, 0.15], [1, 0.25]);

  return (
    <Bleed className="bg-[#f5f5f7] dark:bg-black">
      <div ref={ref} className="h-[320vh]">
        <div className="sticky top-0 flex h-screen flex-col justify-center overflow-hidden">
          <motion.h2
            style={{ opacity: titleOpacity }}
            className="mx-auto mb-10 w-full max-w-5xl px-4 font-[family-name:var(--font-saas-display)] text-3xl font-semibold tracking-tight text-stone-900 sm:px-6 sm:text-5xl dark:text-stone-50"
          >
            {t.title}
          </motion.h2>
          <motion.div
            style={{ x }}
            className="flex w-max gap-6 pl-[max(1rem,calc((100vw-64rem)/2))]"
          >
            {t.items.map((it) => (
              <figure
                key={it.caption}
                className="w-[78vw] shrink-0 sm:w-[44vw] lg:w-[34vw]"
              >
                <div className="aspect-[4/3] overflow-hidden rounded-3xl bg-stone-200 shadow-xl ring-1 ring-black/10 dark:bg-stone-800 dark:ring-white/10">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={it.src}
                    alt=""
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                </div>
                <figcaption className="mt-4 text-base font-medium text-stone-700 dark:text-stone-300">
                  {it.caption}
                </figcaption>
              </figure>
            ))}
          </motion.div>
        </div>
      </div>
    </Bleed>
  );
}
