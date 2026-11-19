"use client";

import Link from "next/link";
import { motion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import { ProppyLogo } from "@/components/brand/ProppyLogo";
import { Bleed } from "./Bleed";
import { SHOTS } from "@/components/saas/ShotFrame";

type Props = {
  t: {
    title: string;
    lead: string;
    ctaStart: string;
    ctaFeatures: string;
    caption: string;
  };
};

/**
 * Hero w stylu apple.com: tytuł znika, a podgląd produktu rośnie z małej karty do pełnego ekranu.
 * Kontener ma 300vh, a scenę trzyma `sticky` - przewijanie steruje animacją.
 */
export function ScrollHero({ t }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress: p } = useScroll({
    target: ref,
    offset: ["start start", "end end"],
  });

  const titleOpacity = useTransform(p, [0, 0.16], [1, 0]);
  const titleY = useTransform(p, [0, 0.3], [0, -90]);
  const titleScale = useTransform(p, [0, 0.3], [1, 0.9]);
  const frameScale = useTransform(p, [0.05, 0.8], [0.5, 1]);
  const frameY = useTransform(p, [0, 0.8], ["42vh", "6vh"]);
  const radius = useTransform(p, [0.05, 0.8], [44, 14]);
  const captionOpacity = useTransform(p, [0.7, 0.9], [0, 1]);
  const glow = useTransform(p, [0, 0.8], [0.7, 0]);

  return (
    <Bleed className="bg-[#f5f5f7] dark:bg-black">
      <div ref={ref} className="h-[320vh]">
        <div className="sticky top-0 flex h-screen flex-col items-center overflow-hidden">
          <motion.div
            aria-hidden
            style={{ opacity: glow }}
            className="pointer-events-none absolute left-1/2 top-[18%] h-[60vh] w-[80vw] -translate-x-1/2 rounded-full bg-[#1e3a5f]/20 blur-3xl dark:bg-[#7eb0d6]/20"
          />
          <motion.div
            style={{ opacity: titleOpacity, y: titleY, scale: titleScale }}
            className="relative z-10 flex max-w-3xl flex-col items-center px-6 pt-32 text-center sm:pt-36"
          >
            <ProppyLogo className="h-20 sm:h-28 md:h-36" alt="Proppy" />
            <h1 className="mt-4 text-2xl font-medium tracking-tight text-stone-800 sm:text-4xl dark:text-stone-100">
              {t.title}
            </h1>
            <p className="mt-4 max-w-md text-base leading-relaxed text-stone-500 dark:text-stone-400">
              {t.lead}
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link
                href="/kontakt"
                className="rounded-full bg-[#1e3a5f] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#16304f] dark:bg-[#9ec5e8] dark:text-stone-950 dark:hover:bg-white"
              >
                {t.ctaStart}
              </Link>
              <Link
                href="/funkcje"
                className="rounded-full border border-[#1e3a5f]/25 px-6 py-3 text-sm font-medium text-[#1e3a5f] transition hover:bg-[#1e3a5f]/5 dark:border-[#9ec5e8]/35 dark:text-[#9ec5e8] dark:hover:bg-white/5"
              >
                {t.ctaFeatures}
              </Link>
            </div>
          </motion.div>

          <motion.figure
            style={{ scale: frameScale, y: frameY, borderRadius: radius }}
            className="absolute bottom-0 left-1/2 z-20 aspect-[16/10] w-[min(94vw,1180px)] -translate-x-1/2 overflow-hidden bg-stone-300 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.5)] ring-1 ring-black/10 dark:bg-stone-800 dark:ring-white/10"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={SHOTS.dashboard}
              alt=""
              className="h-full w-full object-cover"
            />
            <motion.figcaption
              style={{ opacity: captionOpacity }}
              className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-6 text-sm text-white"
            >
              {t.caption}
            </motion.figcaption>
          </motion.figure>
        </div>
      </div>
    </Bleed>
  );
}
