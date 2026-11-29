/**
 * Zakładka „Akcje” panelu biura.
 */
"use client";

import { ExternalLink } from "lucide-react";
import { call, type Agency } from "@/lib/platform/platform-admin";
import { useAdmin } from "../context";
import { Button, dateTime, useConfirm, useToast } from "../ui";

export function ActionsTab({
  agency,
  onClose,
}: {
  agency: Agency;
  onClose: () => void;
}) {
  const { upsert, fail } = useAdmin();
  const toast = useToast();
  const confirm = useConfirm();

  async function run(fn: () => Promise<Agency>, ok: string, close = false) {
    try {
      upsert(await fn());
      toast.ok(ok);
      if (close) onClose();
    } catch (err) {
      fail(err);
    }
  }

  return (
    <div className="space-y-3">
      {agency.state !== "deleted" ? (
        <ActionRow
          title="Wejdź do CRM biura"
          text="Logujesz się jako SUPERUSER z uprawnieniami administratora biura. Konto jest ukryte w zespole, jego danych nie można zmieniać, a każde wejście trafia do dziennika zdarzeń."
        >
          <Button
            variant="primary"
            onClick={async () => {
              // Kartę otwieramy od razu (kliknięcie), bo po await przeglądarka blokuje wyskakujące okna.
              const tab = window.open("about:blank", "_blank");
              try {
                const res = await call<{ url: string }>(
                  "POST",
                  `agencies/${agency.id}/enter`,
                  {},
                );
                if (tab) tab.location.href = res.url;
                else window.location.href = res.url;
              } catch (err) {
                tab?.close();
                fail(err);
              }
            }}
          >
            <ExternalLink className="h-4 w-4" /> Wejdź
          </Button>
        </ActionRow>
      ) : null}
      {agency.state === "deleted" ? (
        <ActionRow
          title="Przywróć biuro"
          text="Biuro wraca do sieci wraz z całymi danymi."
        >
          <Button
            variant="primary"
            onClick={() =>
              run(
                () => call<Agency>("POST", `agencies/${agency.id}/restore`, {}),
                "Biuro przywrócone.",
              )
            }
          >
            Przywróć
          </Button>
        </ActionRow>
      ) : (
        <>
          <ActionRow
            title={
              agency.state === "suspended" ? "Wznów biuro" : "Zawieś biuro"
            }
            text={
              agency.state === "suspended"
                ? "Strona i CRM znów będą działać."
                : "Strona i CRM przestają działać (np. brak płatności). Dane zostają."
            }
          >
            <Button
              onClick={async () => {
                const suspend = agency.state !== "suspended";
                if (
                  suspend &&
                  !(await confirm({
                    title: "Zawiesić biuro?",
                    message: `Użytkownicy biura ${agency.name} utracą dostęp do strony i CRM do czasu wznowienia.`,
                    confirmLabel: "Zawieś",
                    danger: true,
                  }))
                )
                  return;
                await run(
                  () =>
                    call<Agency>("PATCH", `agencies/${agency.id}`, {
                      suspended: suspend,
                    }),
                  suspend ? "Biuro zawieszone." : "Biuro wznowione.",
                );
              }}
            >
              {agency.state === "suspended" ? "Wznów" : "Zawieś"}
            </Button>
          </ActionRow>
          <ActionRow
            title="Usuń biuro"
            text="Usunięcie miękkie: dane zostają w bazie, biuro znika z sieci. Można przywrócić."
          >
            <Button
              variant="danger"
              onClick={async () => {
                if (
                  await confirm({
                    title: "Usunąć biuro?",
                    message: `${agency.name} zniknie z sieci. Dane zostaną w bazie i będzie można je przywrócić.`,
                    confirmLabel: "Usuń",
                    danger: true,
                  })
                ) {
                  await run(
                    () => call<Agency>("DELETE", `agencies/${agency.id}`),
                    "Biuro usunięte.",
                  );
                }
              }}
            >
              Usuń
            </Button>
          </ActionRow>
        </>
      )}
      <p className="pt-1 text-xs text-stone-500">
        Utworzone: {agency.created_on ? dateTime(agency.created_on) : "-"}
      </p>
    </div>
  );
}

function ActionRow({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-stone-200 p-4 dark:border-white/10">
      <div>
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-stone-500">{text}</p>
      </div>
      {children}
    </div>
  );
}
