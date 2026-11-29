/** Kreator nowego biura (okno): dane, adres techniczny z live-sprawdzeniem, własna domena, administrator. */
"use client";

import { CheckCircle2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { call, type CreatedAgency, type NewAgency } from "@/lib/platform/platform-admin";
import { checkSlugAvailable } from "@/lib/platform/platform";
import { useAdmin } from "./context";
import { Button, CopyButton, Field, Modal, useToast } from "./ui";

const EMPTY: NewAgency = {
  name: "",
  slug: "",
  custom_domain: "",
  admin_email: "",
  admin_first_name: "",
  admin_last_name: "",
  phone: "",
  nip: "",
};

const slugify = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ł/g, "l")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);

export function NewAgencyModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { settings, reload, fail } = useAdmin();
  const toast = useToast();
  const [form, setForm] = useState<NewAgency>(EMPTY);
  const [slugTouched, setSlugTouched] = useState(false);
  const [slugState, setSlugState] = useState<{
    ok: boolean | null;
    hint: string;
  }>({ ok: null, hint: "" });
  const [pending, setPending] = useState(false);
  const [created, setCreated] = useState<CreatedAgency | null>(null);

  const set = (key: keyof NewAgency) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  // Adres techniczny podpowiadany z nazwy, dopóki ktoś nie wpisze własnego.
  useEffect(() => {
    if (!slugTouched) setForm((f) => ({ ...f, slug: slugify(f.name) }));
  }, [form.name, slugTouched]);

  // Sprawdzenie dostępności adresu (z opóźnieniem).
  useEffect(() => {
    if (!form.slug) return;
    let cancelled = false;
    const id = setTimeout(() => {
      checkSlugAvailable(form.slug)
        .then(
          (r) =>
            !cancelled &&
            setSlugState({
              ok: Boolean(r.available),
              hint: r.available
                ? "Adres wolny."
                : (r.detail ?? "Adres zajęty."),
            }),
        )
        .catch(() => !cancelled && setSlugState({ ok: null, hint: "" }));
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [form.slug]);

  function close() {
    setForm(EMPTY);
    setSlugTouched(false);
    setSlugState({ ok: null, hint: "" });
    setCreated(null);
    onClose();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    try {
      const result = await call<CreatedAgency>("POST", "agencies", form);
      setCreated(result);
      await reload();
      toast.ok(`Biuro „${result.agency.name}” utworzone.`);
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
      title={created ? "Biuro utworzone" : "Nowe biuro"}
      width="max-w-2xl"
    >
      {created ? (
        <div className="space-y-4 text-sm">
          <div className="flex items-start gap-3 rounded-xl bg-emerald-500/10 p-4 text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
            <p>
              {created.mailed
                ? "Hasło tymczasowe wysłano mailem do administratora biura."
                : "Nie udało się wysłać maila. Przekaż administratorowi hasło ręcznie:"}
            </p>
          </div>
          {created.temp_password ? (
            <div className="flex items-center justify-between rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 dark:border-white/10 dark:bg-white/5">
              <code className="font-mono">{created.temp_password}</code>
              <CopyButton value={created.temp_password} label="Kopiuj hasło" />
            </div>
          ) : null}
          <div className="flex items-center justify-between rounded-lg border border-stone-200 px-3 py-2 dark:border-white/10">
            <a
              href={created.login_url}
              target="_blank"
              rel="noreferrer"
              className="truncate text-indigo-600 underline dark:text-indigo-300"
            >
              {created.login_url}
            </a>
            <CopyButton value={created.login_url} label="Kopiuj adres" />
          </div>
          {form.custom_domain ? null : null}
          <div className="flex justify-end">
            <Button variant="primary" onClick={close}>
              Gotowe
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Nazwa biura"
            value={form.name}
            onChange={set("name")}
            required
            className="sm:col-span-2"
          />
          <Field
            label="Adres techniczny"
            value={form.slug}
            onChange={(e) => {
              setSlugTouched(true);
              set("slug")(e);
            }}
            required
            error={slugState.ok === false ? slugState.hint : null}
            hint={
              slugState.ok
                ? slugState.hint
                : "np. moje-biuro → moje-biuro.localhost"
            }
          />
          <Field
            label="Własna domena (opcjonalnie)"
            value={form.custom_domain ?? ""}
            onChange={set("custom_domain")}
            placeholder="moje-biuro.pl"
            hint={
              settings?.dns_target
                ? `Klient kieruje rekord DNS na: ${settings.dns_target}`
                : "Strona i CRM działają pod tą domeną."
            }
          />
          <Field
            label="E-mail administratora"
            type="email"
            value={form.admin_email}
            onChange={set("admin_email")}
            required
            hint="Tu trafi hasło tymczasowe."
            className="sm:col-span-2"
          />
          <Field
            label="Imię administratora"
            value={form.admin_first_name ?? ""}
            onChange={set("admin_first_name")}
          />
          <Field
            label="Nazwisko administratora"
            value={form.admin_last_name ?? ""}
            onChange={set("admin_last_name")}
          />
          <Field
            label="Telefon"
            value={form.phone ?? ""}
            onChange={set("phone")}
          />
          <Field label="NIP" value={form.nip ?? ""} onChange={set("nip")} />
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button onClick={close}>Anuluj</Button>
            <Button
              type="submit"
              variant="primary"
              loading={pending}
              disabled={slugState.ok === false}
            >
              Utwórz biuro
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
