/** Ceny rynkowe (np. z raportów NBP): import CSV i przegląd miast. Dane widzą wszystkie biura. */
"use client";

import { Download, LineChart, Trash2, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { AdminApiError, call } from "@/lib/platform/platform-admin";
import { useAdmin } from "./context";
import {
  Button,
  Card,
  EmptyState,
  Field,
  Skeleton,
  dateTime,
  useConfirm,
  useToast,
} from "./ui";

type Summary = {
  total: number;
  updated_at: string | null;
  cities: { city: string; points: number; first_year: number; last_year: number }[];
  template: string;
};

const MAX_BYTES = 1_000_000;

export function MarketPricesPage() {
  const { fail } = useAdmin();
  const toast = useToast();
  const confirm = useConfirm();
  const fileRef = useRef<HTMLInputElement>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [text, setText] = useState("");
  const [source, setSource] = useState("NBP");
  const [errors, setErrors] = useState<string[]>([]);
  const [pending, setPending] = useState(false);

  const load = useCallback(async () => {
    try {
      setSummary(await call<Summary>("GET", "market-prices"));
    } catch (e) {
      fail(e);
    }
  }, [fail]);
  useEffect(() => {
    void load();
  }, [load]);

  async function pickFile(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      toast.error("Plik jest za duży (max 1 MB).");
      return;
    }
    setText(await file.text());
    setErrors([]);
  }

  async function submit() {
    setPending(true);
    setErrors([]);
    try {
      const r = await call<{ created: number; updated: number }>(
        "POST",
        "market-prices",
        { csv: text, source },
      );
      toast.ok(`Zaimportowano: ${r.created} nowych, ${r.updated} zaktualizowanych.`);
      setText("");
      if (fileRef.current) fileRef.current.value = "";
      await load();
    } catch (e) {
      if (e instanceof AdminApiError && e.status === 400) setErrors(e.errors);
      else fail(e);
    } finally {
      setPending(false);
    }
  }

  function downloadTemplate() {
    if (!summary) return;
    const blob = new Blob(["﻿" + summary.template + "\n"], {
      type: "text/csv;charset=utf-8",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "ceny-rynkowe-szablon.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function removeCity(city: string) {
    if (
      !(await confirm({
        title: `Usunąć dane dla miasta ${city}?`,
        message: "Wszystkie kwartały tego miasta znikną z wykresów w biurach.",
        confirmLabel: "Usuń",
        danger: true,
      }))
    )
      return;
    try {
      await call("DELETE", `market-prices?city=${encodeURIComponent(city)}`);
      toast.ok("Dane usunięte.");
      await load();
    } catch (e) {
      fail(e);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card
        title="Import danych (CSV)"
        action={
          <Button size="sm" onClick={downloadTemplate} disabled={!summary}>
            <Download className="h-3.5 w-3.5" /> Szablon
          </Button>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-stone-600 dark:text-stone-400">
            Średnie ceny za m² przepisz z raportu NBP. Kolumny:{" "}
            <code className="text-xs">miasto; rynek; rodzaj; rok; kwartal; cena_m2</code>.
            Rynek: pierwotny / wtórny. Rodzaj: ofertowa / transakcyjna. Istniejące
            wpisy (to samo miasto i kwartał) zostaną zaktualizowane.
          </p>
          <Field
            label="Źródło"
            value={source}
            maxLength={100}
            onChange={(e) => setSource(e.target.value)}
          />
          <div className="flex items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv,text/plain"
              className="text-sm"
              onChange={(e) => void pickFile(e.target.files?.[0])}
            />
          </div>
          <textarea
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setErrors([]);
            }}
            rows={8}
            spellCheck={false}
            placeholder={"…albo wklej zawartość CSV tutaj"}
            className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 dark:border-white/10 dark:bg-white/5"
          />
          {errors.length ? (
            <ul
              role="alert"
              className="space-y-1 rounded-lg border border-red-300/60 bg-red-500/5 p-3 text-xs text-red-700 dark:text-red-300"
            >
              {errors.map((er) => (
                <li key={er}>{er}</li>
              ))}
            </ul>
          ) : null}
          <Button
            variant="primary"
            loading={pending}
            disabled={!text.trim()}
            onClick={() => void submit()}
          >
            <Upload className="h-4 w-4" /> Importuj
          </Button>
        </div>
      </Card>

      <Card title="Dostępne dane">
        {!summary ? (
          <Skeleton className="h-40 w-full" />
        ) : summary.cities.length === 0 ? (
          <EmptyState icon={<LineChart className="h-5 w-5" />} title="Brak danych" text="Zaimportuj pierwszy plik CSV." />
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-stone-500">
              {summary.total} wpisów
              {summary.updated_at ? `, ostatnia zmiana ${dateTime(summary.updated_at)}` : ""}
            </p>
            <ul className="divide-y divide-stone-200/70 dark:divide-white/10">
              {summary.cities.map((c) => (
                <li key={c.city} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="font-medium">{c.city}</span>
                  <span className="ml-auto text-xs text-stone-500">
                    {c.points} pkt, {c.first_year}–{c.last_year}
                  </span>
                  <button
                    type="button"
                    onClick={() => void removeCity(c.city)}
                    aria-label={`Usuń dane: ${c.city}`}
                    className="rounded p-1 text-stone-400 hover:bg-red-500/10 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>
    </div>
  );
}
