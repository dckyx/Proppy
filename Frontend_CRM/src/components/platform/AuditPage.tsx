/** Dziennik zdarzeń panelu: logowania i zmiany z filtrem kategorii. */
"use client";

import { RefreshCw, ScrollText } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { call, type AuditEntry } from "@/lib/platform/platform-admin";
import { auditInfo, type AuditGroup } from "./audit-labels";
import { useAdmin } from "./context";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Segmented,
  Skeleton,
  dateTime,
  timeAgo,
  useNow,
} from "./ui";

const FILTERS: { value: AuditGroup | "all"; label: string }[] = [
  { value: "all", label: "Wszystko" },
  { value: "login", label: "Logowania" },
  { value: "agency", label: "Biura" },
  { value: "domain", label: "Domeny" },
  { value: "config", label: "Konfiguracja" },
];

export function AuditPage() {
  const { fail } = useAdmin();
  const now = useNow();
  const [rows, setRows] = useState<AuditEntry[] | null>(null);
  const [group, setGroup] = useState<AuditGroup | "all">("all");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      setRows(await call<AuditEntry[]>("GET", "audit?limit=300"));
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }, [fail]);
  useEffect(() => {
    void load();
  }, [load]);

  const shown = (rows ?? []).filter(
    (r) => group === "all" || auditInfo(r.action).group === group,
  );

  return (
    <Card
      action={
        <div className="flex items-center gap-2">
          <Segmented
            value={group}
            onChange={setGroup}
            options={FILTERS}
            className="hidden sm:inline-flex"
          />
          <Button size="sm" onClick={load} loading={busy} aria-label="Odśwież">
            {busy ? null : <RefreshCw className="h-3.5 w-3.5" />} Odśwież
          </Button>
        </div>
      }
      title="Ostatnie 300 zdarzeń"
    >
      <div className="mb-3 sm:hidden">
        <Segmented
          value={group}
          onChange={setGroup}
          options={FILTERS}
          className="flex w-full overflow-x-auto"
        />
      </div>
      {rows === null ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <EmptyState
          icon={<ScrollText className="h-5 w-5" />}
          title="Brak zdarzeń"
          text="Nic nie pasuje do wybranego filtra."
        />
      ) : (
        <ul className="divide-y divide-stone-100 dark:divide-white/5">
          {shown.map((e) => {
            const info = auditInfo(e.action);
            return (
              <li
                key={e.id}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 text-sm"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <Badge tone={info.tone}>{info.label}</Badge>
                  {e.target ? (
                    <span className="font-medium">{e.target}</span>
                  ) : null}
                  {e.detail ? (
                    <span className="truncate text-stone-500">{e.detail}</span>
                  ) : null}
                </div>
                <div className="flex items-center gap-3 text-xs text-stone-500">
                  {e.ip ? <code className="font-mono">{e.ip}</code> : null}
                  <time dateTime={e.created_at} title={dateTime(e.created_at)}>
                    {timeAgo(e.created_at, now)}
                  </time>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
