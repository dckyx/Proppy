"use client";

/**
 * Potwierdzenie zmiany statusu oferty. Dotyczy statusów kończących sprzedaż
 * lub wyłączających ofertę z obiegu, żeby nie kliknąć ich przez przypadek.
 */

import { Modal, buttonClass } from "@/components/crm/ui";
import { STATUS_LABELS } from "@/lib/crm/property-labels";
import type { PropertyStatus } from "@/types";

const CONFIRM_STATUSES = new Set(["sold", "rented", "archived"]);

export function needsStatusConfirm(next: string): boolean {
  return CONFIRM_STATUSES.has(next);
}

const QUESTION: Record<string, string> = {
  sold: "Oznaczyć ofertę jako sprzedaną?",
  rented: "Oznaczyć ofertę jako wynajętą?",
  archived: "Przenieść ofertę do archiwum?",
};

const HINT: Record<string, string> = {
  sold: "Oferta przestanie być aktywna, a na stronie biura dostanie znacznik „Sprzedana” (zależnie od ustawień widoczności). Możesz ją później przywrócić jako aktywną.",
  rented:
    "Oferta przestanie być aktywna. Możesz ją później przywrócić jako aktywną.",
  archived:
    "Oferta zniknie z listy aktywnych. Z archiwum można ją przywrócić do szkicu.",
};

type Props = {
  /** Status docelowy; null = okno zamknięte. */
  next: string | null;
  /** Nazwa oferty (opcjonalnie, do treści pytania). */
  title?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export function StatusConfirmDialog({
  next,
  title,
  busy,
  onConfirm,
  onCancel,
}: Props) {
  if (!next) return null;
  const label = STATUS_LABELS[next as PropertyStatus] ?? next;
  return (
    <Modal
      title={QUESTION[next] ?? `Zmienić status na „${label}”?`}
      subtitle={title}
      onClose={onCancel}
      footer={
        <>
          <button
            type="button"
            onClick={onCancel}
            className={buttonClass("ghost")}
          >
            Anuluj
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={buttonClass("primary")}
            autoFocus
          >
            Tak, zmień na „{label}”
          </button>
        </>
      }
    >
      <p className="text-sm text-foreground/70">{HINT[next] ?? ""}</p>
    </Modal>
  );
}
