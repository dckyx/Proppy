/** Zakładka "Domeny" w panelu biura */
"use client";

import { Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { call, type Agency } from "@/lib/platform/platform-admin";
import { useAdmin } from "../context";
import {
  Badge,
  Button,
  CopyButton,
  inputCls,
  useConfirm,
  useToast,
} from "../ui";

export function DomainsTab({ agency }: { agency: Agency }) {
  const { upsert, fail } = useAdmin();
  const toast = useToast();
  const confirm = useConfirm();
  const [domain, setDomain] = useState("");
  const [pending, setPending] = useState(false);

  async function run(fn: () => Promise<Agency>, ok: string) {
    try {
      upsert(await fn());
      toast.ok(ok);
    } catch (err) {
      fail(err);
    }
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    await run(
      () => call<Agency>("POST", `agencies/${agency.id}/domains`, { domain }),
      "Domena dodana.",
    );
    setDomain("");
    setPending(false);
  }

  return (
    <div className="space-y-5">
      <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200 dark:divide-white/5 dark:border-white/10">
        {agency.domains.map((d) => (
          <li
            key={d.id}
            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm"
          >
            <span className="flex items-center gap-2">
              <code className="font-mono">{d.domain}</code>
              <CopyButton value={d.domain} label="Kopiuj domenę" />
              {d.is_primary ? <Badge tone="indigo">główna</Badge> : null}
              {d.verified ? null : (
                <Badge tone="amber">niepotwierdzona, strona nie działa</Badge>
              )}
            </span>
            <span className="flex gap-1.5">
              {!d.verified ? (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() =>
                    run(
                      () =>
                        call<Agency>(
                          "POST",
                          `agencies/${agency.id}/domains/${d.id}/verify`,
                          {},
                        ),
                      "Domena potwierdzona. Strona działa pod tym adresem.",
                    )
                  }
                >
                  Sprawdź DNS
                </Button>
              ) : null}
              {!d.is_primary && d.verified ? (
                <Button
                  size="sm"
                  onClick={() =>
                    run(
                      () =>
                        call<Agency>(
                          "PATCH",
                          `agencies/${agency.id}/domains/${d.id}`,
                          {},
                        ),
                      "Zmieniono domenę główną.",
                    )
                  }
                >
                  Ustaw jako główną
                </Button>
              ) : null}
              {agency.domains.length > 1 ? (
                <Button
                  size="sm"
                  variant="danger"
                  aria-label={`Usuń ${d.domain}`}
                  onClick={async () => {
                    if (
                      await confirm({
                        title: "Usunąć domenę?",
                        message: `Strona i CRM przestaną działać pod adresem ${d.domain}.`,
                        confirmLabel: "Usuń",
                        danger: true,
                      })
                    ) {
                      await run(
                        () =>
                          call<Agency>(
                            "DELETE",
                            `agencies/${agency.id}/domains/${d.id}`,
                          ),
                        "Domena usunięta.",
                      );
                    }
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              ) : null}
            </span>
            {d.verification ? (
              <div className="basis-full rounded-lg bg-stone-50 p-3 text-xs dark:bg-white/5">
                <p className="mb-1.5 font-medium">TXT record:</p>
                <p className="flex flex-wrap items-center gap-2">
                  Nazwa:{" "}
                  <code className="font-mono">{d.verification.name}</code>
                  <CopyButton
                    value={d.verification.name}
                    label="Kopiuj nazwę rekordu"
                  />
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-2">
                  Wartość:{" "}
                  <code className="break-all font-mono">
                    {d.verification.value}
                  </code>
                  <CopyButton
                    value={d.verification.value}
                    label="Kopiuj wartość rekordu"
                  />
                </p>
              </div>
            ) : null}
          </li>
        ))}
      </ul>

      <form onSubmit={add} className="flex gap-2">
        <input
          className={inputCls}
          placeholder="dodaj własną domenę, np. moje-biuro.pl"
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
          aria-label="Nowa domena"
        />
        <Button
          type="submit"
          variant="primary"
          loading={pending}
          disabled={!domain}
        >
          Dodaj
        </Button>
      </form>
    </div>
  );
}
