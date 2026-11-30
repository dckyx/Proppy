"use client";

import { Heart } from "lucide-react";
import { toggleFavorite, useFavorites } from "@/lib/site/favorites";
import { copy, useLocale } from "@/lib/i18n";

/** Serduszko "ulubione": zapis tylko w przeglądarce, po świadomym kliknięciu */
export function FavoriteButton({
  id,
  className = "",
}: {
  id: number;
  className?: string;
}) {
  const { locale } = useLocale();
  const favorites = useFavorites();
  const active = favorites.includes(id);
  const t = copy(locale, {
    pl: { add: "Dodaj do ulubionych", remove: "Usuń z ulubionych" },
    en: { add: "Add to favourites", remove: "Remove from favourites" },
  });
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={active ? t.remove : t.add}
      title={active ? t.remove : t.add}
      onClick={(e) => {
        // przycisk leży nad kartą-linkiem, więc nie może otwierać oferty
        e.preventDefault();
        e.stopPropagation();
        toggleFavorite(id);
      }}
      className={`flex h-9 w-9 items-center justify-center rounded-full bg-background/95 text-primary shadow-sm transition hover:scale-105 motion-reduce:transition-none motion-reduce:hover:scale-100 ${className}`}
    >
      <Heart
        size={18}
        strokeWidth={1.75}
        aria-hidden
        className={active ? "fill-red-500 text-red-500" : ""}
      />
    </button>
  );
}
