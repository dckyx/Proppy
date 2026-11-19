"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { Bleed } from "./Bleed";

type Props = {
  t: {
    benefitsTitle: string;
    benefits: { title: string; body: string }[];
    ctaTitle: string;
    ctaLead: string;
    ctaContact: string;
    ctaFeatures: string;
  };
};

export function Closing({ t }: Props) {
  return (
    <>
      <Bleed className="bg-[#f5f5f7] py-24 sm:py-32 dark:bg-black">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <h2 className="max-w-md font-[family-name:var(--font-saas-display)] text-3xl font-semibold tracking-tight text-stone-900 sm:text-5xl dark:text-stone-50">
            {t.benefitsTitle}
          </h2>
          <div className="mt-14 grid gap-5 sm:grid-cols-3">
            {t.benefits.map((b, i) => (
              <motion.div
                key={b.title}
                initial={{ opacity: 0, y: 40 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-80px" }}
                transition={{
                  duration: 0.6,
                  delay: i * 0.1,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="rounded-3xl bg-white p-7 shadow-sm ring-1 ring-black/5 dark:bg-[#111] dark:ring-white/10"
              >
                <div className="h-1 w-8 rounded bg-[#c45c26]" aria-hidden />
                <h3 className="mt-5 text-lg font-semibold text-stone-900 dark:text-stone-50">
                  {b.title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-stone-500 dark:text-stone-400">
                  {b.body}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </Bleed>

      <Bleed className="bg-[#1e3a5f] py-24 text-white sm:py-32 dark:bg-[#0f1c2e]">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto max-w-3xl px-6 text-center"
        >
          <h2 className="font-[family-name:var(--font-saas-display)] text-4xl font-semibold tracking-tight sm:text-6xl">
            {t.ctaTitle}
          </h2>
          <p className="mx-auto mt-5 max-w-md text-lg text-white/70">
            {t.ctaLead}
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Link
              href="/kontakt"
              className="rounded-full bg-white px-7 py-3.5 text-sm font-semibold text-[#1e3a5f] transition hover:bg-[#c45c26] hover:text-white"
            >
              {t.ctaContact}
            </Link>
            <Link
              href="/funkcje"
              className="rounded-full border border-white/35 px-7 py-3.5 text-sm font-medium transition hover:bg-white/10"
            >
              {t.ctaFeatures}
            </Link>
          </div>
        </motion.div>
      </Bleed>
    </>
  );
}
