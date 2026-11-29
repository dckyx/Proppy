/** Nowe biuro demo: jedno pole (nazwa), reszta powstaje sama. Wynik: dane do przekazania klientowi. */
"use client";

import { Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { call, type DemoCreated } from "@/lib/platform/platform-admin";
import { useAdmin } from "./context";
import { Button, CopyButton, Field, Modal, useToast } from "./ui";

export function CredentialsBlock({
  loginUrl,
  email,
  password,
}: {
  loginUrl: string;
  email: string;
  password: string;
}) {
  const bundle = `Adres: ${loginUrl}\nLogin: ${email}\nHasło: ${password}`;
  return (
    <div className="space-y-2 text-sm">
      {[
        ["Adres logowania", loginUrl],
        ["Login", email],
        ["Hasło", password],
      ].map(([k, v]) => (
        <div
          key={k}
          className="flex items-center justify-between gap-3 rounded-lg border border-stone-200 px-3 py-2 dark:border-white/10"
        >
          <span className="min-w-0">
            <span className="block text-[11px] text-stone-500">{k}</span>
            <code className="block truncate font-mono">{v}</code>
          </span>
          <CopyButton value={v} label={`Kopiuj: ${k}`} />
        </div>
      ))}
      <div className="flex items-center justify-end gap-2 pt-1 text-xs text-stone-500">
        Skopiuj wszystko jako gotową wiadomość
        <CopyButton value={bundle} label="Kopiuj komplet dla klienta" />
      </div>
    </div>
  );
}

export function NewDemoModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { reload, fail } = useAdmin();
  const toast = useToast();
  const [name, setName] = useState("");
  const [customDomain, setCustomDomain] = useState("");
  const [pending, setPending] = useState(false);
  const [created, setCreated] = useState<DemoCreated | null>(null);

  function close() {
    setName("");
    setCustomDomain("");
    setCreated(null);
    onClose();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    try {
      const res = await call<DemoCreated>("POST", "demos", {
        name,
        custom_domain: customDomain,
      });
      setCreated(res);
      await reload();
      toast.ok(`Demo „${res.agency.name}” gotowe.`);
    } catch (err) {
      fail(err);
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title={created ? "Demo gotowe" : "Nowe biuro demo"}
      width="max-w-lg"
    >
      {created ? (
        <div className="space-y-4">
          <p className="text-sm text-stone-600 dark:text-stone-300">
            Biuro ma przykładowe oferty, klientów, zgłoszenia, kalendarz i
            zespół. Przekaż klientowi poniższe dane. Hasło widzisz tylko teraz,
            ale możesz je później zresetować w szczegółach biura.
          </p>
          <CredentialsBlock
            loginUrl={created.login_url}
            email={created.email}
            password={created.password}
          />
          <div className="flex justify-end">
            <Button variant="primary" onClick={close}>
              Gotowe
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl bg-indigo-500/5 p-3 text-sm text-stone-600 ring-1 ring-inset ring-indigo-500/20 dark:text-stone-300">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
            <p>
              Tworzy w pełni działające biuro z danymi testowymi i kontem
              administratora. Strona i CRM mają żółty pasek „Wersja
              demonstracyjna”.
            </p>
          </div>
          <Field
            label="Nazwa biura demo"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="np. Biuro Kowalski (demo)"
            required
            hint="Adres techniczny powstanie z nazwy."
          />
          <Field
            label="Własna domena (opcjonalnie)"
            value={customDomain}
            onChange={(e) => setCustomDomain(e.target.value)}
            placeholder="demo.moje-biuro.pl"
          />
          <div className="flex justify-end gap-2">
            <Button onClick={close}>Anuluj</Button>
            <Button type="submit" variant="primary" loading={pending}>
              Utwórz demo
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
