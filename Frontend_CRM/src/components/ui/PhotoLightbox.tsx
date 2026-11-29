"use client";

/**
 * Podgląd zdjęć w pełnym rozmiarze (strzałki / Esc / klik w tło).
 * Wspólny dla strony biura i panelu CRM. Renderowany w portalu na `body`,
 * dzięki czemu żaden element strony (sticky nagłówek, animowane kontenery
 * z transformacją) nie przykrywa go ani nie przesuwa.
 */

import {
  useCallback,
  useEffect,
  useId,
  useState,
  type MouseEvent,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { Photo } from "@/components/ui/Photo";

export type LightboxPhoto = {
  id: number;
  url: string;
  srcset?: string | null;
  alt?: string | null;
};

type PhotoLightboxProps = {
  photos: LightboxPhoto[];
  /** null = zamknięty; liczba = indeks pokazywanego zdjęcia. */
  index: number | null;
  onIndexChange: (index: number | null) => void;
  title: string;
};

export function PhotoLightbox({
  photos,
  index,
  onIndexChange,
  title,
}: PhotoLightboxProps) {
  const labelId = useId();
  const count = photos.length;
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const go = useCallback(
    (delta: number) => {
      if (count < 2 || index === null) return;
      onIndexChange((index + delta + count) % count);
    },
    [count, index, onIndexChange],
  );

  useEffect(() => {
    if (index === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onIndexChange(null);
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === "ArrowRight") go(1);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [index, go, onIndexChange]);

  const item = index !== null ? (photos[index] ?? photos[0]) : null;
  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {item ? (
        <motion.div
          key="lightbox"
          role="dialog"
          aria-modal="true"
          aria-labelledby={labelId}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/85 p-4"
          onClick={() => onIndexChange(null)}
        >
          <p id={labelId} className="sr-only">
            Podgląd galerii: {title}
          </p>

          <button
            type="button"
            onClick={() => onIndexChange(null)}
            className="absolute right-4 top-4 z-[2] rounded-full bg-white/10 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-white/20"
          >
            Zamknij
          </button>

          {count > 1 ? (
            <>
              <LightboxArrow
                side="left"
                onClick={(e) => {
                  e.stopPropagation();
                  go(-1);
                }}
                label="Poprzednie zdjęcie"
              />
              <LightboxArrow
                side="right"
                onClick={(e) => {
                  e.stopPropagation();
                  go(1);
                }}
                label="Następne zdjęcie"
              />
            </>
          ) : null}

          <motion.figure
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-[1] max-h-[88vh] max-w-[min(1100px,94vw)]"
            onClick={(e) => e.stopPropagation()}
          >
            <motion.div
              key={item.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.25 }}
            >
              <Photo
                src={item.url}
                srcSet={item.srcset || undefined}
                sizes="94vw"
                alt={item.alt ?? title}
                priority
                className="max-h-[88vh] w-auto max-w-full rounded-lg object-contain shadow-2xl"
              />
            </motion.div>
            <figcaption className="mt-3 text-center text-sm text-white/75">
              {(index ?? 0) + 1} / {count}
              <span className="mx-2 text-white/35">·</span>
              Kliknij tło lub Esc, aby zamknąć
            </figcaption>
          </motion.figure>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}

function LightboxArrow({
  side,
  onClick,
  label,
}: {
  side: "left" | "right";
  onClick: (e: MouseEvent) => void;
  label: string;
}) {
  const pos = side === "left" ? "left-2 sm:left-3" : "right-2 sm:right-3";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={[
        "absolute top-1/2 z-[2] h-12 w-12 -translate-y-1/2 rounded-full border border-white/20 bg-black/45 text-xl text-white shadow-lg backdrop-blur-sm transition",
        "hover:bg-black/65 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
        pos,
      ].join(" ")}
    >
      {side === "left" ? "‹" : "›"}
    </button>
  );
}
