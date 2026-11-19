"use client";

/**
 * Galeria oferty publicznej + niezależny lightbox (strzałki / Esc).
 * Stan miniatur i podglądu są osobne — przełączanie w lightboxie
 * nie zmienia zdjęcia na stronie i odwrotnie.
 */

import {
  useCallback,
  useEffect,
  useId,
  useState,
  type MouseEvent,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import { Photo } from "@/components/ui/Photo";
import type { PropertyGalleryItem } from "@/types";

type PropertyGalleryProps = {
  items: PropertyGalleryItem[];
  title: string;
};

function sortGallery(items: PropertyGalleryItem[]) {
  return [...items].sort((a, b) => {
    if (a.is_main !== b.is_main) return a.is_main ? -1 : 1;
    return a.order_num - b.order_num;
  });
}

export function PropertyGallery({ items, title }: PropertyGalleryProps) {
  const sorted = sortGallery(items);
  const [active, setActive] = useState(0);
  /** null = zamknięty; liczba = indeks w lightboxie (niezależny od `active`) */
  const [lightbox, setLightbox] = useState<number | null>(null);
  const labelId = useId();

  const current = sorted[active] ?? sorted[0];
  const count = sorted.length;

  const goMain = useCallback(
    (delta: number) => {
      if (count < 2) return;
      setActive((i) => (i + delta + count) % count);
    },
    [count],
  );

  const goLightbox = useCallback(
    (delta: number) => {
      if (count < 2) return;
      setLightbox((i) => (i === null ? i : (i + delta + count) % count));
    },
    [count, setLightbox],
  );

  useEffect(() => {
    if (lightbox === null) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightbox(null);
      if (e.key === "ArrowLeft") goLightbox(-1);
      if (e.key === "ArrowRight") goLightbox(1);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [lightbox, goLightbox]);

  if (!current) {
    return (
      <div className="flex aspect-[16/10] items-center justify-center rounded-agency bg-gradient-to-br from-primary to-secondary text-sm text-background/80">
        Brak zdjęć
      </div>
    );
  }

  const lightboxItem =
    lightbox !== null ? (sorted[lightbox] ?? sorted[0]) : null;

  return (
    <>
      <div className="space-y-3">
        <div className="group relative overflow-hidden rounded-agency border border-primary/10">
          <button
            type="button"
            onClick={() => setLightbox(active)}
            className="block w-full cursor-zoom-in text-left"
            aria-label={`Powiększ zdjęcie: ${title}`}
          >
            <motion.div
              key={current.id}
              initial={{ opacity: 0, scale: 1.02 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            >
              <Photo
                src={current.url}
                srcSet={current.srcset || undefined}
                sizes="(min-width: 1024px) 700px, 100vw"
                alt={current.alt_text ?? title}
                priority={active === 0}
                className="aspect-[16/10] w-full object-cover"
              />
            </motion.div>
          </button>

          {count > 1 ? (
            <>
              <GalleryArrow
                side="left"
                onClick={(e) => {
                  e.stopPropagation();
                  goMain(-1);
                }}
                label="Poprzednie zdjęcie"
              />
              <GalleryArrow
                side="right"
                onClick={(e) => {
                  e.stopPropagation();
                  goMain(1);
                }}
                label="Następne zdjęcie"
              />
              <p className="pointer-events-none absolute bottom-3 right-3 z-[2] rounded-full bg-black/55 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
                {active + 1} / {count}
              </p>
            </>
          ) : null}
        </div>

        {count > 1 ? (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {sorted.map((item, i) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActive(i)}
                className={[
                  "h-16 w-24 shrink-0 overflow-hidden rounded-agency border transition",
                  i === active
                    ? "border-primary ring-1 ring-primary/30"
                    : "border-primary/10 opacity-80 hover:opacity-100",
                ].join(" ")}
                aria-label={`Pokaż zdjęcie ${i + 1}`}
                aria-current={i === active}
              >
                <Photo
                  src={item.thumb_url || item.url}
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <AnimatePresence>
        {lightboxItem ? (
          <motion.div
            key="lightbox"
            role="dialog"
            aria-modal="true"
            aria-labelledby={labelId}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/85 p-4"
            onClick={() => setLightbox(null)}
          >
            <p id={labelId} className="sr-only">
              Podgląd galerii: {title}
            </p>

            <button
              type="button"
              onClick={() => setLightbox(null)}
              className="absolute right-4 top-4 z-[2] rounded-full bg-white/10 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-white/20"
            >
              Zamknij
            </button>

            {count > 1 ? (
              <>
                <GalleryArrow
                  side="left"
                  large
                  onClick={(e) => {
                    e.stopPropagation();
                    goLightbox(-1);
                  }}
                  label="Poprzednie zdjęcie"
                />
                <GalleryArrow
                  side="right"
                  large
                  onClick={(e) => {
                    e.stopPropagation();
                    goLightbox(1);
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
                key={lightboxItem.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.25 }}
              >
                <Photo
                  src={lightboxItem.url}
                  srcSet={lightboxItem.srcset || undefined}
                  sizes="94vw"
                  alt={lightboxItem.alt_text ?? title}
                  priority
                  className="max-h-[88vh] w-auto max-w-full rounded-lg object-contain shadow-2xl"
                />
              </motion.div>
              <figcaption className="mt-3 text-center text-sm text-white/75">
                {(lightbox ?? 0) + 1} / {count}
                <span className="mx-2 text-white/35">·</span>
                Kliknij tło lub Esc, aby zamknąć
              </figcaption>
            </motion.figure>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}

function GalleryArrow({
  side,
  onClick,
  label,
  large = false,
}: {
  side: "left" | "right";
  onClick: (e: MouseEvent) => void;
  label: string;
  large?: boolean;
}) {
  const pos = side === "left" ? "left-2 sm:left-3" : "right-2 sm:right-3";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={[
        "absolute top-1/2 z-[2] -translate-y-1/2 rounded-full border border-white/20 bg-black/45 text-white shadow-lg backdrop-blur-sm transition",
        "hover:bg-black/65 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
        "opacity-90 group-hover:opacity-100",
        pos,
        large ? "h-12 w-12 text-xl" : "h-10 w-10 text-lg",
      ].join(" ")}
    >
      {side === "left" ? "‹" : "›"}
    </button>
  );
}
