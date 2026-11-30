"use client";

/** Dokumenty oferty: pliki, kategoria i widoczność publiczna */

import { useRef, useState } from "react";
import { FilePlus, Loader2, Trash2 } from "@/components/crm/icons";
import {
  deleteDocument,
  patchDocument,
  uploadDocument,
  type CrmPropertyDetail,
} from "@/lib/crm/properties";
import { DOC_CATEGORY_LABELS } from "@/lib/crm/property-labels";
import { SectionCard, useToast } from "@/components/crm/ui";

type DocumentsManagerProps = {
  propertyId: number;
  items: CrmPropertyDetail["documents"];
  onChange: (items: CrmPropertyDetail["documents"]) => void;
};

const CATEGORIES = Object.keys(DOC_CATEGORY_LABELS);

export function DocumentsManager({
  propertyId,
  items,
  onChange,
}: DocumentsManagerProps) {
  const { success, error } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [category, setCategory] = useState("other");
  const [isPublic, setIsPublic] = useState(false);

  async function onUpload(files: FileList | null) {
    if (!files?.length) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      error("Offline", "Brak sieci. Dodawanie dokumentów wymaga połączenia.");
      return;
    }
    setBusy(true);
    try {
      let next = [...items];
      for (const file of Array.from(files)) {
        const doc = await uploadDocument(propertyId, file, category, isPublic);
        next = [doc, ...next];
      }
      onChange(next);
      success("Dokument dodany", fileLabel(files.length));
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

  async function togglePublic(id: number, nextPublic: boolean) {
    setBusy(true);
    try {
      const updated = await patchDocument(propertyId, id, {
        is_public: nextPublic,
      });
      onChange(items.map((d) => (d.id === id ? updated : d)));
    } catch (e) {
      error("Błąd", e instanceof Error ? e.message : "Nie zapisano.");
    } finally {
      setBusy(false);
    }
  }

  async function changeCategory(id: number, nextCat: string) {
    setBusy(true);
    try {
      const updated = await patchDocument(propertyId, id, {
        category: nextCat,
      });
      onChange(items.map((d) => (d.id === id ? updated : d)));
    } catch (e) {
      error("Błąd", e instanceof Error ? e.message : "Nie zapisano.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: number) {
    setBusy(true);
    try {
      await deleteDocument(propertyId, id);
      onChange(items.filter((d) => d.id !== id));
      success("Usunięto", "Dokument usunięty.");
    } catch (e) {
      error("Błąd", e instanceof Error ? e.message : "Nie udało się.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SectionCard
      title="Dokumenty"
      subtitle="Niezbędne dokumenty dotyczące tej nieruchomości. Zaznaczone jako publiczne są widoczne na stronie biura."
    >
      <div className="flex flex-wrap items-end gap-3">
        <label className="block text-xs text-foreground/60">
          Kategoria
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="mt-1 block w-44 rounded-md border border-primary/15 bg-background px-2 py-1.5 text-sm"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {DOC_CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 pb-1.5 text-xs text-foreground/70">
          <input
            type="checkbox"
            checked={isPublic}
            onChange={(e) => setIsPublic(e.target.checked)}
          />
          Publiczny (strona WWW)
        </label>
        <div className="ml-auto">
          <input
            ref={inputRef}
            type="file"
            className="hidden"
            onChange={(e) => void onUpload(e.target.files)}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-agency border border-primary/20 px-3 py-1.5 text-xs font-medium disabled:opacity-50"
          >
            {busy ? (
              <Loader2
                size={14}
                strokeWidth={1.75}
                className="animate-spin"
                aria-hidden
              />
            ) : (
              <FilePlus size={14} strokeWidth={1.75} aria-hidden />
            )}
            {busy ? "Przesyłanie…" : "Dodaj plik"}
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-foreground/45">Brak dokumentów.</p>
      ) : (
        <ul className="divide-y divide-primary/8 rounded-md border border-primary/10">
          {items.map((doc) => (
            <li
              key={doc.id}
              className="flex flex-wrap items-center gap-3 px-3 py-2.5 text-sm"
            >
              <a
                href={doc.url}
                target="_blank"
                rel="noreferrer"
                className="min-w-0 flex-1 truncate font-medium text-primary hover:underline"
              >
                {doc.name}
              </a>
              <select
                value={doc.category}
                disabled={busy}
                onChange={(e) => void changeCategory(doc.id, e.target.value)}
                className="rounded border border-primary/15 bg-background px-2 py-1 text-xs"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {DOC_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-1.5 text-xs text-foreground/65">
                <input
                  type="checkbox"
                  checked={doc.is_public}
                  disabled={busy}
                  onChange={(e) => void togglePublic(doc.id, e.target.checked)}
                />
                Publiczny
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() => void remove(doc.id)}
                className="inline-flex items-center gap-1 text-xs text-red-700 hover:underline"
              >
                <Trash2 size={12} strokeWidth={1.75} aria-hidden />
                Usuń
              </button>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

function fileLabel(n: number) {
  return n === 1 ? "1 plik" : `${n} pliki`;
}
