/** Panel wyceny oferty: uruchomienie zadania Celery, sprawdzanie statusu, średnia, min i max za m² oraz PDF */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Loader2, RefreshCw } from "@/components/crm/icons";
import {
  Badge,
  DataTable,
  SectionCard,
  buttonClass,
  useToast,
  type BadgeTone,
} from "@/components/crm/ui";
import {
  formatM2Price,
  jobStatusLabels,
  jobStatusTone,
} from "@/lib/crm/operations-labels";
import {
  getPropertyValuation,
  getValuation,
  isJobBusy,
  triggerPropertyValuation,
  type CrmComparable,
  type CrmValuation,
} from "@/lib/crm/operations";
import { formatPrice } from "@/lib/crm/property-labels";
import { copy, useLocale, type Locale } from "@/lib/i18n";
import type { JobStatus } from "@/types/ops";

const ui = {
  pl: {
    title: "Wycena rynkowa",
    subtitle:
      "Transakcje RCN w okolicy oferty: średnia, mediana, min/max zł/m².",
    run: "Uruchom wycenę",
    running: "Trwa wycena…",
    loading: "Ładowanie…",
    empty: "Brak wyceny. Uruchom pierwszą wycenę.",
    toastStartTitle: "Wycena…",
    toastStartBody: "Zlecam wycenę, to potrwa chwilę.",
    toastReady: "Wycena gotowa",
    toastReadyPdf: "Możesz pobrać raport PDF.",
    toastReadyBody: "Wyniki poniżej.",
    toastFail: "Wycena nieudana",
    toastFailBody: "Spróbuj uruchomić ponownie.",
    toastError: "Błąd wyceny",
    toastErrorBody: "Nie udało się uruchomić wyceny.",
    avg: "Średnia",
    median: "Mediana",
    min: "Minimum",
    max: "Maksimum",
    offerPrice: "Cena oferty:",
    marketOk: "zgodna z rynkiem",
    aboveAvg: (pct: number) => `${pct}% powyżej średniej`,
    belowAvg: (pct: number) => `${pct}% poniżej średniej`,
    source: "źródło:",
    sample: "próba:",
    outliers: (n: number) =>
      `Z analizy odrzucono ${n} transakcji: nierealne ceny lub metraż oraz grunty zabudowane.`,
    pdf: "Pobierz raport PDF",
    pdfMissing: "PDF jeszcze niedostępny.",
    failed: "Wycena nie powiodła się. Spróbuj ponownie.",
    polling: "Pobieram dane z Geoportalu RCN…",
    comparables: "Podobne transakcje w okolicy",
    comparablesHint: (shown: number, total: number) =>
      `${shown} z ${total}, najbardziej zbliżone metrażem, odległością i datą.`,
    colAddress: "Adres",
    colArea: "Pow.",
    colRooms: "Pok.",
    colFloor: "Piętro",
    colPrice: "Cena",
    colPriceM2: "Cena za m²",
    colDistance: "Odległość",
    addressUnknown: "Adres nieustalony",
    rcnFlat: "RCN lokale",
    rcnHouse: "RCN budynki",
    rcnPlot: "RCN działki",
    offerEstimate: "szacunek z ceny oferty",
    marketEstimate: "szacunek rynkowy",
  },
  en: {
    title: "Market valuation",
    subtitle:
      "RCN transactions near the listing: average, median, min/max PLN/m².",
    run: "Run valuation",
    running: "Valuation in progress…",
    loading: "Loading…",
    empty: "No valuation yet. Run the first one.",
    toastStartTitle: "Valuation…",
    toastStartBody: "Requesting a valuation, this takes a moment.",
    toastReady: "Valuation ready",
    toastReadyPdf: "You can download the PDF report.",
    toastReadyBody: "Results below.",
    toastFail: "Valuation failed",
    toastFailBody: "Please try again.",
    toastError: "Valuation error",
    toastErrorBody: "Could not start the valuation.",
    avg: "Average",
    median: "Median",
    min: "Minimum",
    max: "Maximum",
    offerPrice: "Listing price:",
    marketOk: "in line with the market",
    aboveAvg: (pct: number) => `${pct}% above average`,
    belowAvg: (pct: number) => `${pct}% below average`,
    source: "source:",
    sample: "sample:",
    outliers: (n: number) =>
      `Excluded ${n} transactions: unrealistic prices or area, and built-up land.`,
    pdf: "Download PDF report",
    pdfMissing: "PDF not available yet.",
    failed: "Valuation failed. Please try again.",
    polling: "Fetching data from Geoportal RCN…",
    comparables: "Similar transactions nearby",
    comparablesHint: (shown: number, total: number) =>
      `${shown} of ${total}, closest by area, distance and date.`,
    colAddress: "Address",
    colArea: "Area",
    colRooms: "Rooms",
    colFloor: "Floor",
    colPrice: "Price",
    colPriceM2: "Price per m²",
    colDistance: "Distance",
    addressUnknown: "Address unknown",
    rcnFlat: "RCN flats",
    rcnHouse: "RCN buildings",
    rcnPlot: "RCN plots",
    offerEstimate: "listing estimate",
    marketEstimate: "market estimate",
  },
};

type Ui = (typeof ui)["pl"];

type ValuationPanelProps = {
  propertyId: number;
};

export function ValuationPanel({ propertyId }: ValuationPanelProps) {
  const { locale } = useLocale();
  const t = copy(locale, ui);
  const jobs = jobStatusLabels(locale);
  const { success, error, info } = useToast();
  const [valuation, setValuation] = useState<CrmValuation | null>(null);
  const [loading, setLoading] = useState(true);
  const [triggering, setTriggering] = useState(false);
  const pollRef = useRef<number | null>(null);

  const stopPoll = useCallback(() => {
    if (pollRef.current != null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const startPoll = useCallback(
    (id: number) => {
      stopPoll();
      pollRef.current = window.setInterval(() => {
        void getValuation(id)
          .then((v) => {
            setValuation(v);
            if (!isJobBusy(v.job_status)) {
              stopPoll();
              if (v.job_status === "succeeded") {
                success(t.toastReady, t.toastReadyPdf);
              } else if (v.job_status === "failed") {
                error(t.toastFail, t.toastFailBody);
              }
            }
          })
          .catch(() => {
            /* chwilowe błędy sprawdzania statusu pomijamy */
          });
      }, 900);
    },
    [stopPoll, success, error, t],
  );

  useEffect(() => {
    setLoading(true);
    void getPropertyValuation(propertyId)
      .then((v) => {
        setValuation(v);
        if (v && isJobBusy(v.job_status)) startPoll(v.id);
      })
      .catch(() => setValuation(null))
      .finally(() => setLoading(false));
    return () => stopPoll();
  }, [propertyId, startPoll, stopPoll]);

  async function onTrigger() {
    setTriggering(true);
    info(t.toastStartTitle, t.toastStartBody);
    try {
      const v = await triggerPropertyValuation(propertyId);
      setValuation(v);
      if (isJobBusy(v.job_status)) startPoll(v.id);
      else if (v.job_status === "succeeded") {
        success(t.toastReady, t.toastReadyBody);
      }
    } catch (e) {
      error(t.toastError, e instanceof Error ? e.message : t.toastErrorBody);
    } finally {
      setTriggering(false);
    }
  }

  const busy = triggering || isJobBusy(valuation?.job_status);

  return (
    <SectionCard
      title={t.title}
      subtitle={t.subtitle}
      action={
        <button
          type="button"
          disabled={busy}
          onClick={() => void onTrigger()}
          className={buttonClass("primary", "sm")}
        >
          {busy ? (
            <Loader2
              size={14}
              strokeWidth={1.75}
              className="animate-spin"
              aria-hidden
            />
          ) : (
            <RefreshCw size={14} strokeWidth={1.75} aria-hidden />
          )}
          {busy ? t.running : t.run}
        </button>
      }
    >
      {loading ? (
        <p className="text-sm text-foreground/45">{t.loading}</p>
      ) : !valuation ? (
        <p className="text-sm text-foreground/45">{t.empty}</p>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={[
                "inline-flex rounded-md px-2 py-0.5 text-xs font-medium",
                jobStatusTone(valuation.job_status),
              ].join(" ")}
            >
              {jobs[valuation.job_status as JobStatus] ?? valuation.job_status}
            </span>
            {valuation.source ? (
              <span className="text-xs text-foreground/45">
                {t.source} {formatSource(valuation.source, t)}
              </span>
            ) : null}
            {valuation.sample_size > 0 ? (
              <span className="text-xs text-foreground/45">
                {t.sample} {valuation.sample_size}
                {valuation.radius_m ? ` · ${valuation.radius_m} m` : ""}
              </span>
            ) : null}
          </div>

          {valuation.job_status === "succeeded" ? (
            <>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <Stat
                  label={t.avg}
                  value={formatM2Price(
                    valuation.avg_price_per_m2,
                    valuation.currency,
                    locale,
                  )}
                />
                <Stat
                  label={t.median}
                  value={formatM2Price(
                    valuation.median_price_per_m2,
                    valuation.currency,
                    locale,
                  )}
                />
                <Stat
                  label={t.min}
                  value={formatM2Price(
                    valuation.min_price_per_m2,
                    valuation.currency,
                    locale,
                  )}
                />
                <Stat
                  label={t.max}
                  value={formatM2Price(
                    valuation.max_price_per_m2,
                    valuation.currency,
                    locale,
                  )}
                />
              </div>
              <OfferVsMarket
                offer={valuation.offer_price_per_m2}
                average={valuation.avg_price_per_m2}
                currency={valuation.currency}
                locale={locale}
                t={t}
              />
              {valuation.outliers_removed > 0 ? (
                <p className="text-xs text-foreground/50">
                  {t.outliers(valuation.outliers_removed)}
                </p>
              ) : null}
              {valuation.error_message ? (
                <p className="text-xs text-foreground/50">
                  {valuation.error_message}
                </p>
              ) : null}
              <ComparablesTable
                rows={valuation.comparables ?? []}
                total={valuation.sample_size}
                locale={locale}
                t={t}
              />
              {valuation.pdf_url ? (
                <a
                  href={valuation.pdf_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-agency border border-primary/20 px-3 py-2 text-sm font-medium text-primary transition hover:bg-primary/5"
                >
                  <Download size={16} strokeWidth={1.75} aria-hidden />
                  {t.pdf}
                </a>
              ) : (
                <p className="text-xs text-foreground/45">{t.pdfMissing}</p>
              )}
            </>
          ) : valuation.job_status === "failed" ? (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              {valuation.error_message || t.failed}
            </p>
          ) : isJobBusy(valuation.job_status) ? (
            <div className="flex items-center gap-2 text-sm text-foreground/60">
              <Loader2
                size={16}
                strokeWidth={1.75}
                className="animate-spin text-primary"
                aria-hidden
              />
              {t.polling}
            </div>
          ) : null}
        </div>
      )}
    </SectionCard>
  );
}

function compareWithMarket(
  offer: number,
  average: number,
  t: Ui,
): { text: string; tone: BadgeTone } {
  const diff = (offer / average - 1) * 100;
  if (Math.abs(diff) <= 10) return { text: t.marketOk, tone: "success" };
  if (diff > 0) {
    return {
      text: t.aboveAvg(Math.round(diff)),
      tone: diff <= 25 ? "warning" : "danger",
    };
  }
  return { text: t.belowAvg(Math.round(Math.abs(diff))), tone: "info" };
}

function OfferVsMarket({
  offer,
  average,
  currency,
  locale,
  t,
}: {
  offer: number | null;
  average: number | null;
  currency: string;
  locale: Locale;
  t: Ui;
}) {
  if (!offer || !average) return null;
  const verdict = compareWithMarket(offer, average, t);
  return (
    <div className="flex flex-wrap items-center gap-2.5 rounded-md border border-primary/10 px-3 py-2.5 text-sm">
      <span className="text-foreground/65">{t.offerPrice}</span>
      <strong className="font-heading tabular-nums text-primary">
        {formatM2Price(offer, currency, locale)}
      </strong>
      <Badge tone={verdict.tone} dot>
        {verdict.text}
      </Badge>
    </div>
  );
}

function ComparablesTable({
  rows,
  total,
  locale,
  t,
}: {
  rows: CrmComparable[];
  total: number;
  locale: Locale;
  t: Ui;
}) {
  if (rows.length === 0) return null;
  return (
    <div className="space-y-2 pt-1">
      <div>
        <h3 className="text-sm font-semibold text-foreground">
          {t.comparables}
        </h3>
        <p className="text-xs text-foreground/50">
          {t.comparablesHint(rows.length, total)}
        </p>
      </div>
      <DataTable
        rows={rows}
        rowKey={(row) => `${row.date}-${row.address}-${row.price}-${row.area}`}
        columns={[
          {
            key: "address",
            header: t.colAddress,
            cell: (row) => (
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {row.address || t.addressUnknown}
                </p>
                <p className="text-xs text-foreground/50">{row.date ?? "-"}</p>
              </div>
            ),
          },
          {
            key: "area",
            header: t.colArea,
            cell: (row) => (
              <span className="tabular-nums">
                {row.area.toLocaleString(locale === "en" ? "en-GB" : "pl-PL")}{" "}
                m²
              </span>
            ),
          },
          {
            key: "rooms",
            header: t.colRooms,
            cell: (row) => (
              <span className="tabular-nums">{row.rooms || "-"}</span>
            ),
          },
          {
            key: "floor",
            header: t.colFloor,
            cell: (row) => (
              <span>{row.floor && row.floor !== "N/A" ? row.floor : "-"}</span>
            ),
          },
          {
            key: "price",
            header: t.colPrice,
            className: "text-right",
            cell: (row) => (
              <span className="tabular-nums">
                {formatPrice(row.price, "PLN", locale)}
              </span>
            ),
          },
          {
            key: "price_m2",
            header: t.colPriceM2,
            className: "text-right",
            cell: (row) => (
              <span className="font-semibold tabular-nums text-primary">
                {formatPrice(row.price_m2, "PLN", locale)}
              </span>
            ),
          },
          {
            key: "distance",
            header: t.colDistance,
            className: "text-right",
            cell: (row) => (
              <span className="tabular-nums text-foreground/60">
                {row.distance_m != null ? `${row.distance_m} m` : "-"}
              </span>
            ),
          },
        ]}
      />
    </div>
  );
}

function formatSource(source: string, t: Ui): string {
  if (source.startsWith("rcn:")) {
    const layer = source.slice(4);
    const labels: Record<string, string> = {
      lokale: t.rcnFlat,
      budynki: t.rcnHouse,
      dzialki: t.rcnPlot,
    };
    return labels[layer] ?? `RCN ${layer}`;
  }
  if (source === "offer_estimate") return t.offerEstimate;
  if (source === "market_estimate") return t.marketEstimate;
  return source;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-primary/10 bg-primary/[0.03] px-3 py-2">
      <p className="text-[11px] uppercase tracking-wide text-foreground/45">
        {label}
      </p>
      <p className="mt-0.5 font-heading text-sm font-semibold tabular-nums text-primary">
        {value}
      </p>
    </div>
  );
}
