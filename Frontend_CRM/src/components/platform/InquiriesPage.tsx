/** Zapytania z formularza kontaktowego strony platformy: po nich administrator zakłada biura. */
"use client";

import { Check, Inbox, Mail, Phone, Trash2, Undo2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { call, type Inquiry } from "@/lib/platform/platform-admin";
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
  useConfirm,
  useNow,
  useToast,
} from "./ui";

export function InquiriesPage() {
  const { fail, setInquiryCount } = useAdmin();
  const toast = useToast();
  const confirm = useConfirm();
  const now = useNow();
  const [rows, setRows] = useState<Inquiry[] | null>(null);
  const [filter, setFilter] = useState<"open" | "all">("open");

  const load = useCallback(async () => {
    try {
      const list = await call<Inquiry[]>("GET", "inquiries");
      setRows(list);
      setInquiryCount(list.filter((i) => !i.handled).length);
    } catch (e) {
      fail(e);
    }
  }, [fail, setInquiryCount]);
  useEffect(() => {
    void load();
  }, [load]);

  async function toggle(r: Inquiry) {
    try {
      await call("PATCH", `inquiries/${r.id}`, { handled: !r.handled });
      await load();
    } catch (e) {
      fail(e);
    }
  }

  async function remove(r: Inquiry) {
    if (
      !(await confirm({
        title: "Usunąć zapytanie?",
        message: `Zapytanie od ${r.name} zniknie bezpowrotnie.`,
        confirmLabel: "Usuń",
        danger: true,
      }))
    )
      return;
    try {
      await call("DELETE", `inquiries/${r.id}`);
      await load();
      toast.ok("Zapytanie usunięte.");
    } catch (e) {
      fail(e);
    }
  }

  const shown = (rows ?? []).filter((r) => filter === "all" || !r.handled);

  return (
    <div className="space-y-4">
      <Segmented
        value={filter}
        onChange={setFilter}
        options={[
          { value: "open", label: "Do obsługi" },
          { value: "all", label: "Wszystkie" },
        ]}
      />
      {rows === null ? (
        <Skeleton className="h-32 w-full" />
      ) : shown.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Inbox className="h-5 w-5" />}
            title="Brak zapytań"
            text="Nowe zapytania z formularza kontaktowego pojawią się tutaj."
          />
        </Card>
      ) : (
        shown.map((r) => (
          <Card key={r.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 font-semibold">
                  {r.name}
                  {r.agency_name ? (
                    <span className="font-normal text-stone-500">
                      · {r.agency_name}
                    </span>
                  ) : null}
                  {r.handled ? (
                    <Badge tone="green">obsłużone</Badge>
                  ) : (
                    <Badge tone="indigo">nowe</Badge>
                  )}
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-stone-500">
                  <a
                    href={`mailto:${r.email}`}
                    className="inline-flex items-center gap-1.5 hover:underline"
                  >
                    <Mail className="h-3.5 w-3.5" /> {r.email}
                  </a>
                  {r.phone ? (
                    <a
                      href={`tel:${r.phone}`}
                      className="inline-flex items-center gap-1.5 hover:underline"
                    >
                      <Phone className="h-3.5 w-3.5" /> {r.phone}
                    </a>
                  ) : null}
                  <time dateTime={r.created_at} title={dateTime(r.created_at)}>
                    {timeAgo(r.created_at, now)}
                  </time>
                </p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => toggle(r)}>
                  {r.handled ? (
                    <Undo2 className="h-3.5 w-3.5" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  {r.handled ? "Cofnij" : "Obsłużone"}
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  aria-label="Usuń zapytanie"
                  onClick={() => remove(r)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
            {r.message ? (
              <p className="mt-3 whitespace-pre-wrap rounded-lg bg-stone-50 p-3 text-sm dark:bg-white/5">
                {r.message}
              </p>
            ) : null}
          </Card>
        ))
      )}
    </div>
  );
}
