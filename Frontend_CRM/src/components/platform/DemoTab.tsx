/** Zakładka biura demo: dane dostępowe, przywrócenie danych i przekazanie biura klientowi. */
"use client";

import { ArrowRightCircle, KeyRound, RotateCcw } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import {
  call,
  type Agency,
  type CreatedAgency,
  type DemoCredentials,
} from "@/lib/platform/platform-admin";
import { useAdmin } from "./context";
import { CredentialsBlock } from "./NewDemoModal";
import { Button, CopyButton, Field, Modal, useConfirm, useToast } from "./ui";

function Row({
  icon,
  title,
  text,
  children,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-stone-200 p-4 dark:border-white/10">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 text-indigo-500">{icon}</span>
        <div>
          <p className="text-sm font-medium">{title}</p>
          <p className="text-xs text-stone-500">{text}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

export function DemoTab({
  agency,
  onClose,
}: {
  agency: Agency;
  onClose: () => void;
}) {
  const { upsert, fail, reload } = useAdmin();
  const toast = useToast();
  const confirm = useConfirm();
  const [creds, setCreds] = useState<DemoCredentials | null>(null);
  const [converting, setConverting] = useState(false);
  const [converted, setConverted] = useState<CreatedAgency | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function resetPassword() {
    setBusy("pw");
    try {
      setCreds(
        await call<DemoCredentials>(
          "POST",
          `agencies/${agency.id}/demo/reset-password`,
          {},
        ),
      );
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  }

  async function reseed() {
    const ok = await confirm({
      title: "Przywrócić dane demo?",
      message:
        "Wszystkie zmiany wprowadzone w tym biurze (także przez klienta) zostaną usunięte i wrócą świeże dane przykładowe.",
      confirmLabel: "Przywróć",
      danger: true,
    });
    if (!ok) return;
    setBusy("reseed");
    try {
      upsert(
        await call<Agency>("POST", `agencies/${agency.id}/demo/reseed`, {}),
      );
      toast.ok("Dane demo przywrócone.");
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-3">
      <div className="rounded-xl bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200">
        To biuro demonstracyjne z danymi testowymi. Strona i CRM pokazują żółty
        pasek „Wersja demonstracyjna”.
      </div>

      <Row
        icon={<KeyRound className="h-4 w-4" />}
        title="Dane dostępowe"
        text="Ustawia nowe hasło administratora demo i pokazuje komplet do przekazania."
      >
        <Button onClick={resetPassword} loading={busy === "pw"}>
          Nowe hasło
        </Button>
      </Row>
      <Row
        icon={<RotateCcw className="h-4 w-4" />}
        title="Przywróć dane demo"
        text="Czyści zmiany i wgrywa świeże dane przykładowe."
      >
        <Button onClick={reseed} loading={busy === "reseed"}>
          Przywróć
        </Button>
      </Row>
      <Row
        icon={<ArrowRightCircle className="h-4 w-4" />}
        title="Zakończ demo i skonfiguruj"
        text="Usuwa dane testowe, zdejmuje pasek demo i przekazuje biuro klientowi (nowy administrator, hasło tymczasowe)."
      >
        <Button variant="primary" onClick={() => setConverting(true)}>
          Zakończ demo
        </Button>
      </Row>

      <Modal
        open={creds !== null}
        onClose={() => setCreds(null)}
        title="Dane dostępowe demo"
        width="max-w-lg"
      >
        {creds ? (
          <div className="space-y-4">
            <CredentialsBlock
              loginUrl={creds.login_url}
              email={creds.email}
              password={creds.password}
            />
            <div className="flex justify-end">
              <Button variant="primary" onClick={() => setCreds(null)}>
                Zamknij
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <ConvertModal
        agency={agency}
        open={converting}
        result={converted}
        onClose={() => setConverting(false)}
        onDone={setConverted}
        onFinished={async () => {
          // Dane biura odświeżamy dopiero po zamknięciu okna wyniku (inaczej zakładka Demo znika wcześniej).
          if (converted) {
            upsert(converted.agency);
            await reload();
          }
          setConverting(false);
          setConverted(null);
          onClose();
        }}
      />
    </div>
  );
}

function ConvertModal({
  agency,
  open,
  result,
  onClose,
  onDone,
  onFinished,
}: {
  agency: Agency;
  open: boolean;
  result: CreatedAgency | null;
  onClose: () => void;
  onDone: (r: CreatedAgency) => void;
  onFinished: () => void;
}) {
  const { fail } = useAdmin();
  const [form, setForm] = useState({
    name: agency.name,
    admin_email: "",
    admin_first_name: "",
    admin_last_name: "",
  });
  const [pending, setPending] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    try {
      onDone(
        await call<CreatedAgency>(
          "POST",
          `agencies/${agency.id}/demo/convert`,
          form,
        ),
      );
    } catch (err) {
      fail(err);
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={result ? onFinished : onClose}
      title={result ? "Demo zakończone" : "Zakończ demo i przekaż biuro"}
      width="max-w-lg"
    >
      {result ? (
        <div className="space-y-4 text-sm">
          <p className="rounded-xl bg-emerald-500/10 p-4 text-emerald-800 dark:text-emerald-200">
            {result.mailed
              ? "Dane testowe usunięte. Hasło tymczasowe wysłano mailem do klienta."
              : "Dane testowe usunięte. Nie udało się wysłać maila, przekaż hasło ręcznie:"}
          </p>
          {result.temp_password ? (
            <div className="flex items-center justify-between rounded-lg border border-stone-200 px-3 py-2 dark:border-white/10">
              <code className="font-mono">{result.temp_password}</code>
              <CopyButton value={result.temp_password} label="Kopiuj hasło" />
            </div>
          ) : null}
          <p className="text-stone-500">
            Teraz możesz skonfigurować biuro: własna domena w zakładce Domeny, a
            wygląd strony klient ustawia w CRM.
          </p>
          <div className="flex justify-end">
            <Button variant="primary" onClick={onFinished}>
              Gotowe
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <p className="rounded-xl bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200">
            Wszystkie dane testowe (oferty, klienci, zgłoszenia, kalendarz,
            zespół) zostaną trwale usunięte. Konto administratora demo
            przechodzi na klienta, a ustawienia wyglądu wracają do domyślnych.
          </p>
          <Field
            label="Nazwa biura"
            value={form.name}
            onChange={set("name")}
            required
          />
          <Field
            label="E-mail administratora (klienta)"
            type="email"
            value={form.admin_email}
            onChange={set("admin_email")}
            required
            hint="Tu trafi hasło tymczasowe."
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Imię"
              value={form.admin_first_name}
              onChange={set("admin_first_name")}
            />
            <Field
              label="Nazwisko"
              value={form.admin_last_name}
              onChange={set("admin_last_name")}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button onClick={onClose}>Anuluj</Button>
            <Button type="submit" variant="danger" loading={pending}>
              Zakończ demo i usuń dane testowe
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
