/**
 * Zakładka „Domeny” panelu biura.
 */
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
  const { upsert, fail, settings } = useAdmin();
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
            </span>
            <span className="flex gap-1.5">
              {!d.is_primary ? (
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

      <div className="rounded-xl bg-indigo-500/5 p-4 text-sm ring-1 ring-inset ring-indigo-500/20">
        <p className="font-medium">Jak podłączyć własną domenę</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-stone-600 dark:text-stone-300">
          <li>Dodaj domenę powyżej.</li>
          <li>
            U rejestratora domeny klient ustawia rekord DNS (A lub CNAME) na:{" "}
            {settings?.dns_target ? (
              <code className="font-mono font-semibold">
                {settings.dns_target}
              </code>
            ) : (
              <em>ustaw cel w Ustawieniach</em>
            )}
            .
          </li>
          <li>
            Serwer przed aplikacją (reverse proxy) musi mieć certyfikat HTTPS
            dla tej domeny.
          </li>
        </ol>
      </div>
    </div>
  );
}
