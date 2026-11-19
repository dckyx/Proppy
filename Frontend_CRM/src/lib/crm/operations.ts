/**
 * API wyceny i eksportów portalowych (/api/crm/...).
 */

import type { JobStatus, PortalExportStatus } from "@/types/ops";
import { crmFetch } from "@/lib/crm/http";

export type CrmValuation = {
  id: number;
  property: number;
  avg_price_per_m2: number | null;
  min_price_per_m2: number | null;
  max_price_per_m2: number | null;
  median_price_per_m2: number | null;
  sample_size: number;
  radius_m: number | null;
  currency: string;
  source: string;
  computed_at: string | null;
  job_status: JobStatus | string;
  pdf_url: string;
  error_message: string;
  /** Podobne transakcje RCN (najbardziej zbliżone metrażem, położeniem i datą). */
  comparables: CrmComparable[];
  /** Ile nierealnych transakcji odrzucono przed policzeniem statystyk. */
  outliers_removed: number;
  /** Cena ofertowa za m² — do porównania z medianą rynkową. */
  offer_price_per_m2: number | null;
};

export type CrmComparable = {
  date: string | null;
  address: string | null;
  area: number;
  rooms: number | null;
  floor: string | null;
  price: number;
  price_m2: number;
  distance_m: number | null;
  market: string | null;
};

export type CrmPropertyExport = {
  id: number;
  property: number;
  portal: string;
  status: PortalExportStatus | string;
  external_id: string;
  last_synced_at: string | null;
  error_message: string;
};

export function getPropertyValuation(propertyId: number) {
  return crmFetch<CrmValuation | null>(`properties/${propertyId}/valuation`);
}

export function triggerPropertyValuation(propertyId: number) {
  return crmFetch<CrmValuation>(`properties/${propertyId}/valuation`, {
    method: "POST",
  });
}

export function getValuation(id: number) {
  return crmFetch<CrmValuation>(`valuations/${id}`);
}

export function listPropertyExports(propertyId: number) {
  return crmFetch<{ results: CrmPropertyExport[]; count: number }>(
    `properties/${propertyId}/exports`,
  );
}

export function ensurePropertyExports(propertyId: number) {
  return crmFetch<{ results: CrmPropertyExport[]; count: number }>(
    `properties/${propertyId}/exports`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    },
  );
}

export function syncPropertyExport(propertyId: number, exportId: number) {
  return crmFetch<CrmPropertyExport>(
    `properties/${propertyId}/exports/${exportId}/sync`,
    { method: "POST" },
  );
}

export function updatePropertyExport(
  propertyId: number,
  exportId: number,
  body: { status?: string },
) {
  return crmFetch<CrmPropertyExport>(
    `properties/${propertyId}/exports/${exportId}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export function isJobBusy(status: string | undefined | null): boolean {
  return status === "pending" || status === "running";
}
