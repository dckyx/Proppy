/**
 * Badge'e statusu synchronizacji z portalami (Otodom / OLX / Gratka).
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, RefreshCw } from "@/components/crm/icons";
import { SectionCard, buttonClass, useToast } from "@/components/crm/ui";
import {
  PORTAL_STATUS_LABELS,
  portalStatusTone,
} from "@/lib/crm/operations-labels";
import {
  ensurePropertyExports,
  listPropertyExports,
  syncPropertyExport,
  updatePropertyExport,
  type CrmPropertyExport,
} from "@/lib/crm/operations";
import type { PortalExportStatus } from "@/types/ops";

type PortalExportsPanelProps = {
  propertyId: number;
};

export function PortalExportsPanel({ propertyId }: PortalExportsPanelProps) {
  const { error, success, info } = useToast();
  const [rows, setRows] = useState<CrmPropertyExport[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const pollRef = useRef<number | null>(null);

  const stopPoll = useCallback(() => {
    if (pollRef.current != null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      let data = await listPropertyExports(propertyId);
      if (data.results.length === 0) {
        data = await ensurePropertyExports(propertyId);
      }
      setRows(data.results);
    } catch (e) {
      error(
        "Błąd portali",
        e instanceof Error ? e.message : "Nie udało się wczytać statusów.",
      );
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [propertyId, error]);

  useEffect(() => {
    void load();
    return () => stopPoll();
  }, [load, stopPoll]);

  useEffect(() => {
    const syncing = rows.some((r) => r.status === "syncing");
    if (!syncing) {
      stopPoll();
      return;
    }
    stopPoll();
    pollRef.current = window.setInterval(() => {
      void listPropertyExports(propertyId)
        .then((data) => {
          setRows(data.results);
          if (!data.results.some((r) => r.status === "syncing")) {
            stopPoll();
            success("Synchronizacja", "Statusy portalowe zaktualizowane.");
          }
        })
        .catch(() => undefined);
    }, 1000);
    return () => stopPoll();
  }, [rows, propertyId, stopPoll, success]);

  async function onSync(row: CrmPropertyExport) {
    setBusyId(row.id);
    info("Sync…", `Wysyłam placeholder do ${row.portal}.`);
    try {
      const updated = await syncPropertyExport(propertyId, row.id);
      setRows((prev) => prev.map((r) => (r.id === row.id ? updated : r)));
    } catch (e) {
      error(
        "Błąd sync",
        e instanceof Error ? e.message : "Nie udało się zsynchronizować.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function onToggleDisabled(row: CrmPropertyExport) {
    const next = row.status === "disabled" ? "pending" : "disabled";
    setBusyId(row.id);
    try {
      const updated = await updatePropertyExport(propertyId, row.id, {
        status: next,
      });
      setRows((prev) => prev.map((r) => (r.id === row.id ? updated : r)));
    } catch (e) {
      error(
        "Błąd",
        e instanceof Error ? e.message : "Nie udało się zmienić statusu.",
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <SectionCard
      title="Portale ogłoszeniowe"
      subtitle="Statusy Otodom / OLX / Gratka (bez połączenia z API portali)."
      action={
        <button
          type="button"
          onClick={() => void load()}
          className={buttonClass("secondary", "sm")}
        >
          <RefreshCw size={14} strokeWidth={1.75} aria-hidden />
          Odśwież
        </button>
      }
    >
      {loading ? (
        <p className="text-sm text-foreground/45">Ładowanie…</p>
      ) : (
        <ul className="divide-y divide-primary/8 overflow-hidden rounded-md border border-primary/10">
          {rows.map((row) => {
            const syncing = row.status === "syncing" || busyId === row.id;
            return (
              <li
                key={row.id}
                className="flex flex-wrap items-center gap-3 px-3 py-2.5 text-sm"
              >
                <span className="min-w-[5.5rem] font-medium text-foreground">
                  {row.portal}
                </span>
                <span
                  className={[
                    "inline-flex rounded-md px-2 py-0.5 text-xs font-medium",
                    portalStatusTone(row.status),
                  ].join(" ")}
                >
                  {PORTAL_STATUS_LABELS[row.status as PortalExportStatus] ??
                    row.status}
                </span>
                {row.external_id ? (
                  <span className="text-xs text-foreground/45">
                    ID: {row.external_id}
                  </span>
                ) : null}
                <span className="ml-auto flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={syncing || row.status === "disabled"}
                    onClick={() => void onSync(row)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline disabled:opacity-40"
                  >
                    {syncing ? (
                      <Loader2
                        size={12}
                        strokeWidth={1.75}
                        className="animate-spin"
                        aria-hidden
                      />
                    ) : null}
                    Sync
                  </button>
                  <button
                    type="button"
                    disabled={busyId === row.id}
                    onClick={() => void onToggleDisabled(row)}
                    className="text-xs text-foreground/55 hover:underline"
                  >
                    {row.status === "disabled" ? "Włącz" : "Wyłącz"}
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}
