/**
 * Wnioski agentów o usunięcie klienta: administrator zatwierdza albo odrzuca.
 * Panel pojawia się tylko, gdy są oczekujące wnioski.
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Check, Loader2, TriangleAlert, X } from "@/components/crm/icons";
import { buttonClass, useToast } from "@/components/crm/ui";
import {
  decideClientDeletion,
  listClientDeletionRequests,
  type ClientDeletionRequest,
} from "@/lib/crm/deletions";

export function ClientDeletionRequests({
  onApproved,
}: {
  /** Po zatwierdzeniu odświeżamy listę klientów. */
  onApproved: () => void;
}) {
  const { success, error } = useToast();
  const [rows, setRows] = useState<ClientDeletionRequest[]>([]);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setRows((await listClientDeletionRequests()).results);
    } catch {
      setRows([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function decide(id: number, decision: "approve" | "reject") {
    setBusyId(id);
    try {
      await decideClientDeletion(id, decision);
      success(
        decision === "approve" ? "Klient usunięty" : "Wniosek odrzucony",
        decision === "approve"
          ? "Agent dostał powiadomienie."
          : "Klient zostaje w bazie.",
      );
      setRows((prev) => prev.filter((r) => r.id !== id));
      if (decision === "approve") onApproved();
    } catch (e) {
      error("Błąd", e instanceof Error ? e.message : "Spróbuj ponownie.");
    } finally {
      setBusyId(null);
    }
  }

  if (rows.length === 0) return null;

  return (
    <div className="rounded-agency border border-amber-300/60 bg-amber-500/[0.07] p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-amber-900">
        <TriangleAlert size={16} strokeWidth={1.75} aria-hidden />
        Wnioski o usunięcie klientów ({rows.length})
      </p>
      <ul className="mt-3 space-y-2">
        {rows.map((r) => (
          <li
            key={r.id}
            className="flex flex-wrap items-center gap-3 rounded-md border border-amber-200/70 bg-background px-3 py-2"
          >
            <div className="min-w-0 flex-1 basis-56">
              <Link
                href={`/crm/clients/${r.client_id}`}
                className="text-sm font-medium text-foreground hover:text-primary"
              >
                {r.label}
              </Link>
              <p className="text-xs text-foreground/55">
                Wniosek od: {r.requested_by || "agent"} ·{" "}
                {new Date(r.created_at).toLocaleDateString("pl-PL")}
              </p>
            </div>
            <button
              type="button"
              disabled={busyId === r.id}
              onClick={() => void decide(r.id, "reject")}
              className={buttonClass("secondary", "sm")}
            >
              <X size={14} strokeWidth={1.75} aria-hidden />
              Odrzuć
            </button>
            <button
              type="button"
              disabled={busyId === r.id}
              onClick={() => void decide(r.id, "approve")}
              className={buttonClass("danger", "sm")}
            >
              {busyId === r.id ? (
                <Loader2 size={14} className="animate-spin" aria-hidden />
              ) : (
                <Check size={14} strokeWidth={1.75} aria-hidden />
              )}
              Zatwierdź usunięcie
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
