/**
 * Lista powiadomień — nieprzeczytane wyróżnione, ikona i kolor wg rodzaju zdarzenia.
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { CrmPageHeader } from "@/components/crm/CrmPageHeader";
import {
  Bell,
  Calendar,
  ChartColumn,
  Check,
  ClipboardList,
  FileText,
  Inbox,
  Sparkles,
  type LucideIcon,
} from "@/components/crm/icons";
import {
  buttonClass,
  CardListSkeleton,
  EmptyState,
  SegmentedControl,
  useToast,
} from "@/components/crm/ui";
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type CrmNotification,
} from "@/lib/crm/notifications";
import { formatDateTime, formatRelativeTime } from "@/lib/crm/pipeline-labels";

type Filter = "all" | "unread";

const FILTER_OPTIONS = [
  { value: "all" as const, label: "Wszystkie" },
  { value: "unread" as const, label: "Nieprzeczytane" },
];

/** Wygląd powiadomienia zależnie od rodzaju: etykieta, ikona i kolor kółka. */
const TYPE_STYLE: Record<
  string,
  { label: string; icon: LucideIcon; tone: string }
> = {
  lead: { label: "Lead", icon: Inbox, tone: "bg-amber-500/15 text-amber-800" },
  match: {
    label: "Dopasowanie",
    icon: Sparkles,
    tone: "bg-violet-500/15 text-violet-800",
  },
  appointment: {
    label: "Spotkanie",
    icon: Calendar,
    tone: "bg-sky-500/15 text-sky-800",
  },
  task: {
    label: "Zadanie",
    icon: ClipboardList,
    tone: "bg-emerald-500/15 text-emerald-800",
  },
  contract: {
    label: "Umowa",
    icon: FileText,
    tone: "bg-rose-500/15 text-rose-800",
  },
  valuation: {
    label: "Wycena",
    icon: ChartColumn,
    tone: "bg-teal-500/15 text-teal-800",
  },
  system: {
    label: "System",
    icon: Bell,
    tone: "bg-foreground/10 text-foreground/65",
  },
};

const FALLBACK_STYLE = TYPE_STYLE.system;

export default function CrmNotificationsPage() {
  const { error, success } = useToast();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<CrmNotification[]>([]);
  const [filter, setFilter] = useState<Filter>("all");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listNotifications(
        filter === "unread" ? { is_read: false } : {},
      );
      setRows(data.results);
    } catch (e) {
      error(
        "Błąd",
        e instanceof Error ? e.message : "Nie udało się pobrać powiadomień.",
      );
    } finally {
      setLoading(false);
    }
  }, [filter, error]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onRead(id: number) {
    try {
      await markNotificationRead(id);
      setRows((prev) =>
        prev.map((r) => (r.id === id ? { ...r, is_read: true } : r)),
      );
    } catch (e) {
      error("Błąd", e instanceof Error ? e.message : "Nie udało się oznaczyć.");
    }
  }

  async function onReadAll() {
    try {
      const res = await markAllNotificationsRead();
      success("Gotowe", `Oznaczono ${res.updated} powiadomień.`);
      void load();
    } catch (e) {
      error("Błąd", e instanceof Error ? e.message : "Nie udało się.");
    }
  }

  const unreadCount = rows.filter((r) => !r.is_read).length;

  return (
    <section className="space-y-6">
      <CrmPageHeader
        title="Powiadomienia"
        description="Leady, terminy i inne zdarzenia w biurze, z linkiem do rekordu."
        icon={Bell}
        actions={
          <>
            <SegmentedControl
              ariaLabel="Filtr powiadomień"
              value={filter}
              onChange={setFilter}
              options={FILTER_OPTIONS}
            />
            <button
              type="button"
              disabled={unreadCount === 0}
              onClick={() => void onReadAll()}
              className={buttonClass("secondary")}
            >
              <Check size={15} strokeWidth={1.75} aria-hidden />
              Oznacz wszystkie
            </button>
          </>
        }
      />

      {loading ? (
        <CardListSkeleton count={4} />
      ) : rows.length === 0 ? (
        <EmptyState
          title={
            filter === "unread" ? "Wszystko przeczytane" : "Brak powiadomień"
          }
          description="Gdy pojawią się nowe leady lub zdarzenia, zobaczysz je tutaj."
          icon={Inbox}
        />
      ) : (
        <ul className="space-y-2.5">
          <AnimatePresence initial={false}>
            {rows.map((n, i) => {
              const style = TYPE_STYLE[n.type] ?? FALLBACK_STYLE;
              const Icon = style.icon;
              const link = n.link_url?.startsWith("/crm") ? n.link_url : null;
              return (
                <motion.li
                  key={n.id}
                  layout="position"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97 }}
                  transition={{
                    duration: 0.3,
                    ease: [0.22, 1, 0.36, 1],
                    delay: Math.min(i, 8) * 0.03,
                  }}
                  className={[
                    "flex items-start gap-3.5 rounded-agency border bg-background px-4 py-3.5 shadow-sm transition-colors",
                    n.is_read
                      ? "border-primary/10 opacity-75"
                      : "border-accent/50 bg-accent/[0.06]",
                  ].join(" ")}
                >
                  <span
                    className={[
                      "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                      style.tone,
                    ].join(" ")}
                  >
                    <Icon size={17} strokeWidth={1.75} aria-hidden />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                      <p
                        className={[
                          "text-sm text-foreground",
                          n.is_read ? "font-medium" : "font-semibold",
                        ].join(" ")}
                      >
                        {n.title}
                      </p>
                      <span className="text-[11px] font-medium uppercase tracking-wide text-foreground/40">
                        {style.label}
                      </span>
                    </div>
                    {n.body || n.message ? (
                      <p className="mt-0.5 text-sm text-foreground/65">
                        {n.body || n.message}
                      </p>
                    ) : null}
                    <p
                      className="mt-1 text-xs text-foreground/45"
                      title={formatDateTime(n.created_at)}
                    >
                      {formatRelativeTime(n.created_at)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {link ? (
                      <Link
                        href={link}
                        onClick={() => {
                          if (!n.is_read) void onRead(n.id);
                        }}
                        className={buttonClass("secondary", "sm")}
                      >
                        Otwórz
                      </Link>
                    ) : null}
                    {!n.is_read ? (
                      <button
                        type="button"
                        onClick={() => void onRead(n.id)}
                        className={buttonClass("ghost", "sm")}
                      >
                        Przeczytane
                      </button>
                    ) : null}
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
    </section>
  );
}
