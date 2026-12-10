/** Ustawienia platformy i bezpieczeństwo konta administratora (hasło i odciski palca) */
"use client";

import { Fingerprint, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import {
  addFingerprint,
  call,
  type Passkey,
  type PlatformSettings,
} from "@/lib/platform/platform-admin";
import { useAdmin } from "./context";
import {
  Button,
  Card,
  Field,
  Skeleton,
  dateTime,
  errorText,
  inputCls,
  useConfirm,
  useToast,
} from "./ui";

export function SettingsPage() {
  const { settings } = useAdmin();
  if (!settings) return <Skeleton className="h-64 w-full" />;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <GeneralCard settings={settings} />
      <div className="space-y-6">
        <PasswordCard />
        <FingerprintsCard />
      </div>
    </div>
  );
}

function GeneralCard({ settings }: { settings: PlatformSettings }) {
  const { setSettings, fail } = useAdmin();
  const toast = useToast();
  const [form, setForm] = useState(settings);
  const [pending, setPending] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    try {
      const next = await call<PlatformSettings>("PUT", "settings", form);
      setSettings(next);
      setForm(next);
      toast.ok("Ustawienia zapisane.");
    } catch (err) {
      fail(err);
    } finally {
      setPending(false);
    }
  }

  return (
    <Card title="Konfiguracja ogólna" className="h-fit">
      <form onSubmit={save} className="space-y-5">
        <Field
          label="Limit biur (0 = bez limitu)"
          type="number"
          min={0}
          value={form.max_agencies}
          onChange={(e) =>
            setForm({ ...form, max_agencies: Number(e.target.value) })
          }
        />
        <Field
          label="E-mail wsparcia"
          type="email"
          value={form.support_email}
          onChange={(e) => setForm({ ...form, support_email: e.target.value })}
        />
        <Field
          label="Cel rekordu DNS dla własnych domen"
          value={form.dns_target}
          onChange={(e) => setForm({ ...form, dns_target: e.target.value })}
          placeholder="np. 203.0.113.10 lub app.twojaplatforma.pl"
          hint="Pokazywany przy dodawaniu własnej domeny biura."
        />
        <label className="block space-y-1.5 text-sm">
          <span className="font-medium text-stone-700 dark:text-stone-200">
            Wspólny szablon robots.txt dla wszystkich biur
          </span>
          <textarea
            className={`${inputCls} min-h-32 font-mono text-xs`}
            value={form.robots_txt_template}
            maxLength={4000}
            onChange={(e) =>
              setForm({ ...form, robots_txt_template: e.target.value })
            }
            placeholder={"User-agent: *\nAllow: /\n\nSitemap: {sitemap}"}
            spellCheck={false}
          />
          <span className="block text-xs text-stone-500">
            Puste pole = szablon domyślny. Symbole: {"{sitemap}"} (adres mapy
            strony biura) i {"{host}"} (adres strony biura). Panel CRM i API są
            zawsze blokowane, a biura demonstracyjne i zawieszone dostają
            blokadę całej strony, niezależnie od szablonu.
          </span>
        </label>
        <div className="flex justify-end">
          <Button type="submit" variant="primary" loading={pending}>
            Zapisz
          </Button>
        </div>
      </form>
    </Card>
  );
}

function PasswordCard() {
  const { fail } = useAdmin();
  const toast = useToast();
  const [pw, setPw] = useState({ current: "", next: "", repeat: "" });
  const [pending, setPending] = useState(false);
  const mismatch = pw.repeat !== "" && pw.next !== pw.repeat;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (mismatch) return;
    setPending(true);
    try {
      await call("POST", "password", {
        current_password: pw.current,
        new_password: pw.next,
      });
      setPw({ current: "", next: "", repeat: "" });
      toast.ok("Hasło zmienione.");
    } catch (err) {
      fail(err);
    } finally {
      setPending(false);
    }
  }

  return (
    <Card title="Zmiana hasła">
      <form onSubmit={submit} className="space-y-4">
        <Field
          label="Aktualne hasło"
          type="password"
          autoComplete="current-password"
          value={pw.current}
          onChange={(e) => setPw({ ...pw, current: e.target.value })}
          required
        />
        <Field
          label="Nowe hasło"
          type="password"
          autoComplete="new-password"
          hint="Min. 12 znaków."
          value={pw.next}
          onChange={(e) => setPw({ ...pw, next: e.target.value })}
          required
        />
        <Field
          label="Powtórz nowe hasło"
          type="password"
          autoComplete="new-password"
          error={mismatch ? "Hasła nie są takie same." : null}
          value={pw.repeat}
          onChange={(e) => setPw({ ...pw, repeat: e.target.value })}
          required
        />
        <div className="flex justify-end">
          <Button
            type="submit"
            variant="primary"
            loading={pending}
            disabled={mismatch}
          >
            Zmień hasło
          </Button>
        </div>
      </form>
    </Card>
  );
}

function FingerprintsCard() {
  const { fail } = useAdmin();
  const toast = useToast();
  const confirm = useConfirm();
  const [keys, setKeys] = useState<Passkey[] | null>(null);
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);

  const load = () =>
    call<Passkey[]>("GET", "passkeys").then(setKeys).catch(fail);
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function add() {
    setPending(true);
    try {
      await addFingerprint(name.trim() || "Kolejne urządzenie");
      setName("");
      await load();
      toast.ok("Odcisk palca dodany.");
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Card title="Odciski palca (urządzenia)">
      {keys === null ? (
        <Skeleton className="h-16 w-full" />
      ) : (
        <ul className="mb-4 divide-y divide-stone-100 text-sm dark:divide-white/5">
          {keys.map((k) => (
            <li
              key={k.id}
              className="flex items-center justify-between gap-3 py-2.5"
            >
              <span className="flex items-center gap-3">
                <Fingerprint className="h-5 w-5 text-indigo-500" />
                <span>
                  <span className="block font-medium">{k.name}</span>
                  <span className="block text-xs text-stone-500">
                    dodany {dateTime(k.created_at)}
                    {k.last_used_at
                      ? `, użyty ${dateTime(k.last_used_at)}`
                      : ""}
                  </span>
                </span>
              </span>
              {keys.length > 1 ? (
                <Button
                  size="sm"
                  variant="danger"
                  aria-label={`Usuń ${k.name}`}
                  onClick={async () => {
                    if (
                      !(await confirm({
                        title: "Usunąć odcisk palca?",
                        message: `Urządzenie „${k.name}” nie zaloguje się już do panelu.`,
                        confirmLabel: "Usuń",
                        danger: true,
                      }))
                    )
                      return;
                    try {
                      await call("DELETE", `passkeys/${k.id}`);
                      await load();
                      toast.ok("Odcisk usunięty.");
                    } catch (err) {
                      fail(err);
                    }
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <input
          className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 dark:border-white/10 dark:bg-white/5"
          placeholder="Nazwa urządzenia (np. telefon)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="Nazwa nowego urządzenia"
        />
        <Button variant="primary" onClick={add} loading={pending}>
          Dodaj
        </Button>
      </div>
      <p className="mt-3 text-xs text-stone-500">
        Dodaj odcisk z drugiego urządzenia, żeby nie stracić dostępu. Awaryjnie:{" "}
        <code>create_platform_admin --reset-fingerprints</code> na serwerze.
      </p>
    </Card>
  );
}
