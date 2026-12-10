"use client";

/** Galeria oferty publicznej z niezależnym powiększeniem (strzałki i Esc) */

import {
  useCallback,
  useState,
  type MouseEvent,
} from "react";
import { motion } from "motion/react";
import { Photo } from "@/components/ui/Photo";
import { PhotoLightbox } from "@/components/ui/PhotoLightbox";
import { useLocale } from "@/lib/i18n";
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
  const { t } = useLocale();
  const sorted = sortGallery(items);
  const [active, setActive] = useState(0);
  /** null oznacza zamknięte, a liczba to numer zdjęcia w powiększeniu */
  const [lightbox, setLightbox] = useState<number | null>(null);

  const current = sorted[active] ?? sorted[0];
  const count = sorted.length;

  const goMain = useCallback(
    (delta: number) => {
      if (count < 2) return;
      setActive((i) => (i + delta + count) % count);
    },
    [count],
  );

  if (!current) {
    return (
      <div className="flex aspect-[16/10] items-center justify-center rounded-agency bg-gradient-to-br from-primary to-secondary text-sm text-background/80">
        {t("public.gallery.empty")}
      </div>
    );
  }

  return (
    <>
      <div className="space-y-3">
        <div className="group relative overflow-hidden rounded-agency border border-primary/10">
          <button
            type="button"
            onClick={() => setLightbox(active)}
            className="block w-full cursor-zoom-in text-left"
            aria-label={t("public.gallery.zoom", { title })}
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
                label={t("public.gallery.prev")}
              />
              <GalleryArrow
                side="right"
                onClick={(e) => {
                  e.stopPropagation();
                  goMain(1);
                }}
                label={t("public.gallery.next")}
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
                aria-label={t("public.gallery.show", { n: i + 1 })}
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

      <PhotoLightbox
        photos={sorted.map((g) => ({
          id: g.id,
          url: g.url,
          srcset: g.srcset,
          alt: g.alt_text,
        }))}
        index={lightbox}
        onIndexChange={setLightbox}
        title={title}
      />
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
