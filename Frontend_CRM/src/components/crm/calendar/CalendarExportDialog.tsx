/**
 * Eksport kalendarza: plik .ics (jednorazowo) albo subskrypcja (Apple / Google / Outlook),
 * która sama się odświeża po zmianach w CRM.
 */
"use client";

import { useEffect, useState } from "react";
import { Copy, Download, RefreshCw } from "@/components/crm/icons";
import { Modal, buttonClass, inputClass, useConfirm, useToast } from "@/components/crm/ui";
import {
  getCalendarFeed,
  regenerateCalendarFeed,
} from "@/lib/crm/appointments";

export function CalendarExportDialog({
  agent,
  onClose,
}: {
  /** Kalendarz do pobrania jako plik (id agenta albo "all"); subskrypcja jest zawsze „moja”. */
  agent: string;
  onClose: () => void;
}) {
  const { success, error } = useToast();
  const confirm = useConfirm();
  const [path, setPath] = useState<string | null>(null);

  useEffect(() => {
    getCalendarFeed()
      .then((r) => setPath(r.path))
      .catch(() => error("Błąd", "Nie udało się pobrać linku subskrypcji."));
  }, [error]);

  const httpsUrl = path ? `${window.location.origin}${path}` : "";
  const webcalUrl = httpsUrl.replace(/^https?:/, "webcal:");
  const googleUrl = httpsUrl
    ? `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcalUrl)}`
    : "#";
  const fileUrl = `/api/crm/calendar/export${agent && agent !== "me" ? `?agent=${agent}` : ""}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(httpsUrl);
      success("Skopiowano", "Wklej link w ustawieniach kalendarza.");
    } catch {
      error("Błąd", "Nie udało się skopiować linku.");
    }
  }

  async function regenerate() {
    const ok = await confirm({
      title: "Odnowić link subskrypcji?",
      description: "Stary link przestanie działać, a kalendarz trzeba będzie zasubskrybować ponownie.",
      confirmLabel: "Odnów",
    });
    if (!ok) return;
    try {
      setPath((await regenerateCalendarFeed()).path);
    } catch {
      error("Błąd", "Nie udało się odnowić linku.");
    }
  }

  return (
    <Modal
      title="Eksport kalendarza"
      subtitle="Przenieś spotkania do Apple Calendar, Google, Outlooka lub Androida."
      onClose={onClose}
      footer={
        <button type="button" onClick={onClose} className={buttonClass("ghost", "md")}>
          Zamknij
        </button>
      }
    >
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Subskrypcja (zalecane)</h3>
          <p className="text-xs text-foreground/60">
            Twój kalendarz CRM pojawi się w aplikacji i będzie sam się
            aktualizował (nowe i przesunięte spotkania, odświeżanie co ok. godzinę).
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <a
              href={webcalUrl || "#"}
              className={buttonClass("primary", "md")}
              aria-disabled={!path}
            >
              Apple / Outlook (webcal)
            </a>
            <a
              href={googleUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClass("secondary", "md")}
              aria-disabled={!path}
            >
              Kalendarz Google
            </a>
          </div>
          <div className="flex gap-2">
            <input
              readOnly
              value={httpsUrl}
              onFocus={(e) => e.currentTarget.select()}
              aria-label="Link subskrypcji"
              className={`${inputClass} min-w-0 flex-1 text-xs`}
            />
            <button
              type="button"
              onClick={() => void copy()}
              className={buttonClass("secondary", "md")}
              aria-label="Kopiuj link"
            >
              <Copy size={16} aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => void regenerate()}
              className={buttonClass("ghost", "md")}
              aria-label="Odnów link"
              title="Odnów link (stary przestanie działać)"
            >
              <RefreshCw size={16} aria-hidden />
            </button>
          </div>
          <p className="text-[11px] text-foreground/50">
            Link jest tajny — każdy, kto go ma, widzi Twoje spotkania. Google
            odświeża subskrypcje rzadziej (do kilkunastu godzin). Subskrypcja
            wymaga adresu dostępnego z internetu.
          </p>
        </section>

        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Jednorazowy plik .ics</h3>
          <p className="text-xs text-foreground/60">
            Cały widoczny kalendarz jako plik do zaimportowania (bez późniejszych
            aktualizacji).
          </p>
          <a href={fileUrl} download className={buttonClass("secondary", "md")}>
            <Download size={16} aria-hidden /> Pobierz kalendarz (.ics)
          </a>
        </section>

    </Modal>
  );
}
