/** Lista pod dzwonkiem: nieprzeczytane powiadomienia, linki do szczegółów i oznaczanie jako przeczytane */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Bell, Check, Inbox } from "@/components/crm/icons";
import {
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type CrmNotification,
} from "@/lib/crm/notifications";

function formatWhen(iso: string | null | undefined): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString("pl-PL", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function NotificationsDropdown() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<CrmNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    try {
      const [countRes, listRes] = await Promise.all([
        getUnreadNotificationCount(),
        listNotifications(),
      ]);
      setUnread(countRes.count);
      setItems(listRes.results.slice(0, 8));
    } catch {
      /* pomijamy, gdy brak internetu albo użytkownik jest niezalogowany */
    }
  }, []);

  useEffect(() => {
    void refresh();
    const id = window.setInterval(() => void refresh(), 45_000);
    return () => window.clearInterval(id);
  }, [refresh]);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    void refresh().finally(() => setLoading(false));
  }, [open, refresh]);

  useEffect(() => {
    if (!open) return;
    function onPointer(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function onItemClick(n: CrmNotification) {
    setOpen(false);
    if (!n.is_read) {
      try {
        await markNotificationRead(n.id);
        setUnread((c) => Math.max(0, c - 1));
        setItems((prev) =>
          prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)),
        );
      } catch {
        /* pomijamy */
      }
    }
    if (n.link_url?.startsWith("/crm")) {
      router.push(n.link_url);
    }
  }

  async function onMarkAll() {
    try {
      await markAllNotificationsRead();
      setUnread(0);
      setItems((prev) => prev.map((x) => ({ ...x, is_read: true })));
    } catch {
      /* pomijamy */
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label={`Powiadomienia${unread ? `, ${unread} nieprzeczytane` : ""}`}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="relative flex h-9 w-9 items-center justify-center rounded-agency border border-primary/12 text-foreground/65 transition hover:bg-primary/5 hover:text-primary"
      >
        <Bell size={16} strokeWidth={1.75} aria-hidden />
        {unread > 0 ? (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-primary">
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className="absolute right-0 z-40 mt-2 w-[min(100vw-2rem,22rem)] overflow-hidden rounded-agency border border-primary/12 bg-background shadow-lg"
            role="menu"
          >
            <div className="flex items-center justify-between border-b border-primary/8 px-3 py-2">
              <p className="text-xs font-semibold text-primary">
                Powiadomienia
              </p>
              {unread > 0 ? (
                <button
                  type="button"
                  onClick={() => void onMarkAll()}
                  className="inline-flex items-center gap-1 text-[11px] text-foreground/55 transition hover:text-primary"
                >
                  <Check size={12} strokeWidth={1.75} aria-hidden />
                  Oznacz wszystkie
                </button>
              ) : null}
            </div>

            <div className="max-h-80 overflow-y-auto">
              {loading && items.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-foreground/45">
                  Ładowanie…
                </p>
              ) : items.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-3 py-8 text-center">
                  <Inbox
                    size={20}
                    strokeWidth={1.75}
                    className="text-foreground/35"
                    aria-hidden
                  />
                  <p className="text-xs text-foreground/45">Brak powiadomień</p>
                </div>
              ) : (
                <ul className="divide-y divide-primary/6">
                  {items.map((n) => (
                    <li key={n.id}>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void onItemClick(n)}
                        className={[
                          "flex w-full flex-col gap-0.5 px-3 py-2.5 text-left transition hover:bg-primary/5",
                          n.is_read ? "opacity-70" : "",
                        ].join(" ")}
                      >
                        <span className="flex items-start justify-between gap-2">
                          <span className="text-sm font-medium text-primary">
                            {n.title}
                          </span>
                          {!n.is_read ? (
                            <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                          ) : null}
                        </span>
                        <span className="line-clamp-2 text-xs text-foreground/55">
                          {n.body || n.message}
                        </span>
                        <span className="text-[10px] text-foreground/40">
                          {formatWhen(n.created_at)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="border-t border-primary/8 px-3 py-2">
              <Link
                href="/crm/notifications"
                onClick={() => setOpen(false)}
                className="block text-center text-xs font-medium text-primary transition hover:opacity-70"
              >
                Zobacz wszystkie
              </Link>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
