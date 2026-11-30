/** Mapa osadzona na stronie oferty */
"use client";

import { MapClickLock } from "@/components/ui/MapClickLock";

export function LockedMap({
  src,
  title,
  hint,
}: {
  src: string;
  title: string;
  hint: string;
}) {
  return (
    <MapClickLock
      hint={hint}
      className="rounded-agency border border-primary/10"
    >
      <iframe title={title} src={src} className="h-64 w-full" loading="lazy" />
    </MapClickLock>
  );
}
