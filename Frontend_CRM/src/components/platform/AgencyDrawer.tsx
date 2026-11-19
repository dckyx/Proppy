/** Panel boczny biura: dane, domeny (z instrukcją DNS), administratorzy i akcje (zawieś / usuń). */
"use client";

import { ExternalLink, KeyRound, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { call, type Agency, type AgencyAdmin } from "@/lib/platform-admin";
import { tenantCrmLoginUrl, tenantSiteUrl } from "@/lib/saas/platform";
import { useAdmin } from "./context";
import { DemoTab } from "./DemoTab";
import {
  Badge,
  Button,
  CopyButton,
  Field,
  Modal,
  Segmented,
  Skeleton,
  dateTime,
  inputCls,
  useConfirm,
  useNow,
  timeAgo,
  useToast,
} from "./ui";

type Tab = "demo" | "data" | "domains" | "admins" | "actions";

const STATE = {
  active: ["green", "Aktywne"],
  suspended: ["amber", "Zawieszone"],
  deleted: ["stone", "Usunięte"],
} as const;

export function AgencyDrawer({
  agency,
  onClose,
}: {
  agency: Agency | null;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>("data");
  // Przy otwarciu innego biura wracamy do pierwszej zakładki (dla demo: zakładka Demo).
  useEffect(
    () => setTab(agency?.is_demo ? "demo" : "data"),
    [agency?.id, agency?.is_demo],
  );

  return (
    <Modal
      open={agency !== null}
      onClose={onClose}
      side
      width="max-w-xl"
      title={
        agency ? (
          <span className="flex items-center gap-2">
            {agency.name}
            <Badge tone={STATE[agency.state][0]}>
              {STATE[agency.state][1]}
            </Badge>
          </span>
        ) : (
          ""
        )
      }
    >
      {agency ? (
        <div className="space-y-5">
          <Segmented
            value={tab}
            onChange={setTab}
            className="w-full [&>button]:flex-1 [&>button]:justify-center"
            options={[
              ...(agency.is_demo
                ? [{ value: "demo" as Tab, label: "Demo" }]
                : []),
              { value: "data", label: "Dane" },
              { value: "domains", label: `Domeny (${agency.domains.length})` },
              { value: "admins", label: "Administratorzy" },
              { value: "actions", label: "Akcje" },
            ]}
          />
          {tab === "demo" && agency.is_demo ? (
            <DemoTab agency={agency} onClose={onClose} />
          ) : null}
          {tab === "data" ? <DataTab agency={agency} /> : null}
          {tab === "domains" ? <DomainsTab agency={agency} /> : null}
          {tab === "admins" ? <AdminsTab agency={agency} /> : null}
          {tab === "actions" ? (
            <ActionsTab agency={agency} onClose={onClose} />
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}

function DataTab({ agency }: { agency: Agency }) {
  const { upsert, fail } = useAdmin();
  const toast = useToast();
  const [form, setForm] = useState({
    name: agency.name,
    email: agency.email,
    phone: agency.phone,
    nip: agency.nip,
  });
  const [pending, setPending] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function save(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    try {
      upsert(await call<Agency>("PATCH", `agencies/${agency.id}`, form));
      toast.ok("Zapisano.");
    } catch (err) {
      fail(err);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <Field label="Nazwa" value={form.name} onChange={set("name")} required />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="E-mail biura"
          type="email"
          value={form.email}
          onChange={set("email")}
        />
        <Field label="Telefon" value={form.phone} onChange={set("phone")} />
      </div>
      <Field label="NIP" value={form.nip} onChange={set("nip")} />
      <dl className="grid grid-cols-2 gap-3 rounded-xl bg-stone-50 p-4 text-sm dark:bg-white/5">
        <div>
          <dt className="text-xs text-stone-500">Schemat bazy</dt>
          <dd className="font-mono">{agency.schema_name}</dd>
        </div>
        <div>
          <dt className="text-xs text-stone-500">Utworzone</dt>
          <dd>{agency.created_on ?? "-"}</dd>
        </div>
        <div>
          <dt className="text-xs text-stone-500">Użytkownicy</dt>
          <dd>{agency.stats.users ?? "-"}</dd>
        </div>
        <div>
          <dt className="text-xs text-stone-500">Oferty</dt>
          <dd>{agency.stats.properties ?? "-"}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <a
            className="inline-flex items-center gap-1.5 text-sm text-indigo-600 hover:underline dark:text-indigo-300"
            href={tenantSiteUrl(agency.primary_domain, agency.schema_name)}
            target="_blank"
            rel="noreferrer"
          >
            Strona <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <a
            className="inline-flex items-center gap-1.5 text-sm text-indigo-600 hover:underline dark:text-indigo-300"
            href={tenantCrmLoginUrl(agency.primary_domain, agency.schema_name)}
            target="_blank"
            rel="noreferrer"
          >
            Logowanie CRM <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
        <Button type="submit" variant="primary" loading={pending}>
          Zapisz zmiany
        </Button>
      </div>
    </form>
  );
}

function DomainsTab({ agency }: { agency: Agency }) {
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

function AdminsTab({ agency }: { agency: Agency }) {
  const { fail } = useAdmin();
  const toast = useToast();
  const confirm = useConfirm();
  const now = useNow();
  const [admins, setAdmins] = useState<AgencyAdmin[] | null>(null);
  const [revealed, setRevealed] = useState<string | null>(null);

  useEffect(() => {
    call<AgencyAdmin[]>("GET", `agencies/${agency.id}/admins`)
      .then(setAdmins)
      .catch(fail);
  }, [agency.id, fail]);

  async function reset(u: AgencyAdmin) {
    const ok = await confirm({
      title: "Nowe hasło tymczasowe?",
      message: `Użytkownik ${u.username} dostanie nowe hasło tymczasowe i będzie musiał ustawić własne. Obecne hasło przestanie działać.`,
      confirmLabel: "Ustaw nowe hasło",
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await call<{ mailed: boolean; temp_password?: string }>(
        "POST",
        `agencies/${agency.id}/admins/${u.id}/reset-password`,
        {},
      );
      if (res.mailed)
        toast.ok("Hasło tymczasowe wysłano na prywatny e-mail użytkownika.");
      else setRevealed(res.temp_password ?? null);
    } catch (err) {
      fail(err);
    }
  }

  return (
    <div className="space-y-4">
      {admins === null ? (
        <Skeleton className="h-20 w-full" />
      ) : admins.length === 0 ? (
        <p className="text-sm text-stone-500">
          Brak administratorów w tym biurze.
        </p>
      ) : (
        <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200 dark:divide-white/5 dark:border-white/10">
          {admins.map((u) => (
            <li
              key={u.id}
              className="flex flex-wrap items-center justify-between gap-3 px-3 py-3 text-sm"
            >
              <div className="min-w-0">
                <p className="font-medium">
                  {u.name || u.username}{" "}
                  <span className="font-normal text-stone-500">
                    @{u.username}
                  </span>
                </p>
                <p className="truncate text-xs text-stone-500">
                  {u.email || "brak e-maila"} · ostatnie logowanie:{" "}
                  {u.last_login ? timeAgo(u.last_login, now) : "nigdy"}
                  {!u.has_private_email ? " · brak prywatnego e-maila" : ""}
                </p>
              </div>
              <Button size="sm" onClick={() => reset(u)}>
                <KeyRound className="h-3.5 w-3.5" /> Nowe hasło
              </Button>
            </li>
          ))}
        </ul>
      )}
      {revealed ? (
        <div className="space-y-2 rounded-xl bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200">
          <p>
            Nie wysłano maila (brak prywatnego adresu lub błąd). Przekaż hasło
            ręcznie. Pokazane tylko teraz:
          </p>
          <div className="flex items-center justify-between rounded-lg bg-white/60 px-3 py-2 dark:bg-black/20">
            <code className="font-mono">{revealed}</code>
            <CopyButton value={revealed} label="Kopiuj hasło" />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ActionsTab({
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
