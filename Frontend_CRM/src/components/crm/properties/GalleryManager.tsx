"use client";

/** Galeria zdjęć oferty: upload, główne zdjęcie, kolejność, usuwanie. */

import { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Loader2,
  Star,
  Trash2,
} from "@/components/crm/icons";
import {
  deleteGalleryItem,
  patchGalleryItem,
  reorderGallery,
  uploadGalleryImage,
  type CrmPropertyDetail,
} from "@/lib/crm/properties";
import { SectionCard, buttonClass, useToast } from "@/components/crm/ui";
import { Photo } from "@/components/ui/Photo";

type GalleryManagerProps = {
  propertyId: number;
  items: CrmPropertyDetail["gallery"];
  onChange: (items: CrmPropertyDetail["gallery"]) => void;
};

export function GalleryManager({
  propertyId,
  items,
  onChange,
}: GalleryManagerProps) {
  const { success, error } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function onUpload(files: FileList | null) {
    if (!files?.length) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      error("Offline", "Brak sieci. Dodawanie zdjęć wymaga połączenia.");
      return;
    }
    setBusy(true);
    try {
      let next = [...items];
      for (const file of Array.from(files)) {
        const created = await uploadGalleryImage(
          propertyId,
          file,
          next.length === 0,
        );
        next = [...next, created].sort((a, b) => a.order_num - b.order_num);
      }
      onChange(next);
      success("Dodano zdjęcia", `${files.length} plik(ów) w galerii.`);
    } catch (e) {
      error(
        "Nie udało się wgrać plików",
        e instanceof Error ? e.message : "Spróbuj ponownie.",
      );
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function setMain(id: number) {
    setBusy(true);
    try {
      await patchGalleryItem(propertyId, id, { is_main: true });
      onChange(items.map((g) => ({ ...g, is_main: g.id === id })));
      success("Zdjęcie główne", "Ustawiono miniaturę oferty.");
    } catch (e) {
      error("Błąd", e instanceof Error ? e.message : "Nie udało się.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: number) {
    setBusy(true);
    try {
      await deleteGalleryItem(propertyId, id);
      const next = items.filter((g) => g.id !== id);
      if (next.length && !next.some((g) => g.is_main)) {
        next[0] = { ...next[0], is_main: true };
      }
      onChange(next);
      success("Usunięto", "Zdjęcie usunięte z galerii.");
    } catch (e) {
      error("Błąd", e instanceof Error ? e.message : "Nie udało się.");
    } finally {
      setBusy(false);
    }
  }

  async function move(id: number, dir: -1 | 1) {
    const idx = items.findIndex((g) => g.id === id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= items.length) return;
    const next = [...items];
    const [row] = next.splice(idx, 1);
    next.splice(target, 0, row);
    onChange(next);
    setBusy(true);
    try {
      const ordered = await reorderGallery(
        propertyId,
        next.map((g) => g.id),
      );
      onChange(ordered);
    } catch (e) {
      error("Kolejność", e instanceof Error ? e.message : "Nie zapisano.");
      onChange(items);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SectionCard
      title="Galeria zdjęć"
      subtitle="Pierwsze zdjęcie jest zdjęciem głównym. W tej samej kolejności zdjęcia są na stronie biura."
      action={
        <div>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => void onUpload(e.target.files)}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className={buttonClass("secondary", "sm")}
          >
            {busy ? (
              <Loader2
                size={14}
                strokeWidth={1.75}
                className="animate-spin"
                aria-hidden
              />
            ) : (
              <ImagePlus size={14} strokeWidth={1.75} aria-hidden />
            )}
            {busy ? "Przesyłanie…" : "Dodaj zdjęcia"}
          </button>
        </div>
      }
    >
      {items.length === 0 ? (
        <p className="text-sm text-foreground/45">
          Brak zdjęć. Pierwsze dodane zostanie zdjęciem głównym.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((g, i) => (
            <li
              key={g.id}
              className="overflow-hidden rounded-md border border-primary/10 bg-primary/[0.02]"
            >
              <Photo
                src={g.thumb_url || g.url}
                className="aspect-[4/3] w-full object-cover"
              />
              <div className="flex flex-wrap items-center gap-1.5 p-2">
                {g.is_main ? (
                  <span className="inline-flex items-center gap-1 rounded bg-primary px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-background">
                    <Star size={10} strokeWidth={2} aria-hidden />
                    Główne
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void setMain(g.id)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                  >
                    <Star size={12} strokeWidth={1.75} aria-hidden />
                    Ustaw jako główne
                  </button>
                )}
                <span className="ml-auto flex gap-1">
                  <button
                    type="button"
                    disabled={busy || i === 0}
                    onClick={() => void move(g.id, -1)}
                    className="rounded border border-primary/15 p-1 disabled:opacity-30"
                    aria-label="W górę"
                  >
                    <ArrowUp size={12} strokeWidth={1.75} aria-hidden />
                  </button>
                  <button
                    type="button"
                    disabled={busy || i === items.length - 1}
                    onClick={() => void move(g.id, 1)}
                    className="rounded border border-primary/15 p-1 disabled:opacity-30"
                    aria-label="W dół"
                  >
                    <ArrowDown size={12} strokeWidth={1.75} aria-hidden />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void remove(g.id)}
                    className="rounded border border-red-200 p-1 text-red-700"
                    aria-label="Usuń"
                  >
                    <Trash2 size={12} strokeWidth={1.75} aria-hidden />
                  </button>
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
