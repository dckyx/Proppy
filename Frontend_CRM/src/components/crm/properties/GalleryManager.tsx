"use client";

/** Galeria zdjęć oferty: upload, główne zdjęcie, kolejność, usuwanie. */

import { useRef, useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ChevronDown,
  GripVertical,
  ImagePlus,
  Loader2,
  Star,
  Trash2,
  Upload,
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
import { PhotoLightbox } from "@/components/ui/PhotoLightbox";

type GalleryManagerProps = {
  propertyId: number;
  items: CrmPropertyDetail["gallery"];
  onChange: (items: CrmPropertyDetail["gallery"]) => void;
};

/** Ile zdjęć widać w zwiniętej galerii. */
const COLLAPSED_COUNT = 6;

type GalleryItem = CrmPropertyDetail["gallery"][number];

function SortablePhoto({
  item,
  busy,
  onOpen,
  onMain,
  onRemove,
}: {
  item: GalleryItem;
  busy: boolean;
  onOpen: () => void;
  onMain: () => void;
  onRemove: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={[
        "group relative overflow-hidden rounded-md border bg-primary/[0.02]",
        isDragging
          ? "z-10 border-primary shadow-xl ring-2 ring-primary/30"
          : "border-primary/10",
      ].join(" ")}
    >
      <div
        {...attributes}
        {...listeners}
        aria-label="Przeciągnij, aby zmienić kolejność"
        title="Kliknij, aby powiększyć"
        onClick={onOpen}
        className="cursor-zoom-in touch-none active:cursor-grabbing"
      >
        <Photo
          src={item.thumb_url || item.url}
          className="pointer-events-none aspect-[4/3] w-full object-cover"
        />
        <span className="absolute left-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-md bg-black/55 text-white opacity-80 transition group-hover:opacity-100">
          <GripVertical size={14} strokeWidth={1.75} aria-hidden />
        </span>
      </div>
      <div className="flex items-center gap-1.5 p-2">
        {item.is_main ? (
          <span className="inline-flex items-center gap-1 rounded bg-primary px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-background">
            <Star size={10} strokeWidth={2} aria-hidden />
            Główne
          </span>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={onMain}
            title="Ustaw jako główne"
            aria-label="Ustaw jako główne"
            className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-medium text-primary hover:underline"
          >
            <Star size={12} strokeWidth={1.75} aria-hidden />
            Ustaw
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={onRemove}
          className="ml-auto rounded border border-red-200 p-1 text-red-700"
          aria-label="Usuń"
        >
          <Trash2 size={12} strokeWidth={1.75} aria-hidden />
        </button>
      </div>
    </li>
  );
}

export function GalleryManager({
  propertyId,
  items,
  onChange,
}: GalleryManagerProps) {
  const { success, error } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [viewer, setViewer] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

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
      // Zdjęcie główne zawsze wędruje na początek galerii.
      const picked = items.find((g) => g.id === id);
      onChange(
        picked
          ? [picked, ...items.filter((g) => g.id !== id)].map((g, i) => ({
              ...g,
              is_main: i === 0,
              order_num: i,
            }))
          : items,
      );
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

  async function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const from = items.findIndex((g) => g.id === active.id);
    const to = items.findIndex((g) => g.id === over.id);
    if (from < 0 || to < 0) return;
    const previous = items;
    // Pierwsze zdjęcie w kolejności jest zawsze głównym.
    const next = arrayMove(items, from, to).map((g, i) => ({
      ...g,
      is_main: i === 0,
    }));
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
      onChange(previous);
    } finally {
      setBusy(false);
    }
  }

  const visible = expanded ? items : items.slice(0, COLLAPSED_COUNT);
  const hiddenCount = items.length - visible.length;

  return (
    <SectionCard
      title="Galeria zdjęć"
      subtitle="Przeciągnij zdjęcia, aby zmienić kolejność. Zdjęcie główne jest zawsze pierwsze, więc przeciągnięcie zdjęcia na początek ustawia je jako główne."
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
          {items.length > 0 ? (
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
          ) : null}
        </div>
      }
    >
      {items.length === 0 ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            void onUpload(e.dataTransfer.files);
          }}
          className={[
            "flex min-h-72 flex-col items-center justify-center gap-3 rounded-agency border-2 border-dashed px-6 py-12 text-center transition-colors",
            dragOver
              ? "border-primary bg-primary/10"
              : "border-primary/25 bg-primary/[0.03]",
          ].join(" ")}
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <ImagePlus size={28} strokeWidth={1.6} aria-hidden />
          </span>
          <div>
            <p className="text-base font-semibold text-foreground">
              Oferta nie ma jeszcze zdjęć
            </p>
            <p className="mx-auto mt-1 max-w-md text-sm text-foreground/55">
              Dobre zdjęcia to podstawa oferty. Dodaj je teraz lub przeciągnij
              pliki tutaj. Pierwsze dodane zostanie zdjęciem głównym, a
              kolejność zmienisz potem przeciąganiem.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className={buttonClass("primary")}
          >
            {busy ? (
              <Loader2
                size={16}
                strokeWidth={1.75}
                className="animate-spin"
                aria-hidden
              />
            ) : (
              <Upload size={16} strokeWidth={1.75} aria-hidden />
            )}
            {busy ? "Przesyłanie…" : "Dodaj zdjęcia"}
          </button>
        </div>
      ) : (
        <>
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={(e) => void onDragEnd(e)}
          >
            <SortableContext
              items={visible.map((g) => g.id)}
              strategy={rectSortingStrategy}
            >
              <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                {visible.map((g) => (
                  <SortablePhoto
                    key={g.id}
                    item={g}
                    busy={busy}
                    onOpen={() => setViewer(g.id)}
                    onMain={() => void setMain(g.id)}
                    onRemove={() => void remove(g.id)}
                  />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
          {items.length > COLLAPSED_COUNT ? (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-agency border border-primary/15 py-2 text-sm font-medium text-primary transition hover:bg-primary/5"
            >
              <ChevronDown
                size={16}
                strokeWidth={1.75}
                aria-hidden
                className={expanded ? "rotate-180 transition" : "transition"}
              />
              {expanded
                ? "Zwiń galerię"
                : `Pokaż wszystkie zdjęcia (jeszcze ${hiddenCount})`}
            </button>
          ) : null}
        </>
      )}
      <PhotoLightbox
        photos={items.map((g) => ({
          id: g.id,
          url: g.url,
          srcset: g.srcset,
        }))}
        index={viewer === null ? null : items.findIndex((g) => g.id === viewer)}
        onIndexChange={(i) =>
          setViewer(i === null ? null : (items[i]?.id ?? null))
        }
        title="Galeria oferty"
      />
    </SectionCard>
  );
}
