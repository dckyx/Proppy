/**
 * Zakładka „Dane” panelu biura.
 */
"use client";

import { ExternalLink } from "lucide-react";
import { useState, type FormEvent } from "react";
import { call, type Agency } from "@/lib/platform/platform-admin";
import { tenantCrmLoginUrl, tenantSiteUrl } from "@/lib/platform/platform";
import { useAdmin } from "../context";
import { Button, Field, useToast } from "../ui";

export function DataTab({ agency }: { agency: Agency }) {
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
