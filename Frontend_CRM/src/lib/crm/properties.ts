/**
 * Wywołania API nieruchomości w CRM przez proxy Next.js (/api/crm/...).
 */

import { withUploadRetry } from "@/lib/core/upload-retry";
import { crmFetch } from "@/lib/crm/http";

export type CrmPropertyListItem = {
  id: number;
  property_type: string;
  transaction_type: string;
  status: string;
  title: string;
  slug: string;
  area: number;
  price: number;
  currency: string;
  price_pln_calculated: number | null;
  location: {
    city: string;
    district?: string;
    street?: string;
    building_number?: string;
    coordinates?: { type: "Point"; coordinates: [number, number] } | null;
    show_exact_location?: boolean;
    show_street?: boolean;
    show_building_number?: boolean;
  } | null;
  main_image_url?: string | null;
  main_image_srcset?: string;
  rooms?: number | null;
  owner_name?: string | null;
  agent_name?: string | null;
  deleted_at?: string | null;
  heat?: number;
  is_hot?: boolean;
  allowed_transitions: string[];
};

export type CrmDictItem = { id: number; name: string };

export type CrmPropertyDetail = CrmPropertyListItem & {
  /** Pełna galeria: tylko w szczegółach (lista ma samo zdjęcie główne). */
  gallery: Array<{
    id: number;
    url: string;
    thumb_url?: string | null;
    srcset?: string;
    is_main: boolean;
    order_num: number;
    alt_text: string | null;
  }>;
  description: string;
  documents: Array<{
    id: number;
    url: string;
    name: string;
    category: string;
    is_public: boolean;
  }>;
  owner: {
    id: number;
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
  } | null;
  agent: {
    id: number;
    first_name: string;
    last_name: string;
    email: string;
    photo_url?: string | null;
    role?: string;
  } | null;
  heating: CrmDictItem[];
  media: CrmDictItem[];
  security: CrmDictItem[];
  features: CrmDictItem[];
  flat: Record<string, unknown> | null;
  house: Record<string, unknown> | null;
  plot: Record<string, unknown> | null;
  show_owner_contact: boolean;
  key_number: string;
};

type Paginated<T> = {
  count: number;
  results: T[];
};

export function listProperties(
  params: Record<string, string | number | boolean | null | undefined> = {},
) {
  return crmFetch<Paginated<CrmPropertyListItem>>("properties", {
    searchParams: params,
  });
}

export function getProperty(id: number) {
  return crmFetch<CrmPropertyDetail>(`properties/${id}`);
}

export function createProperty(body: unknown) {
  return crmFetch<CrmPropertyDetail>("properties", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function updateProperty(id: number, body: unknown) {
  return crmFetch<CrmPropertyDetail>(`properties/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function softDeleteProperty(id: number) {
  return crmFetch<void>(`properties/${id}`, { method: "DELETE" });
}

export function restoreProperty(id: number) {
  return crmFetch<CrmPropertyDetail>(`properties/${id}/restore`, {
    method: "POST",
  });
}

export function changePropertyStatus(id: number, status: string) {
  return crmFetch<CrmPropertyDetail>(`properties/${id}/status`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
}

export function getDictionary(
  kind: "heating" | "media" | "security" | "features",
) {
  return crmFetch<{ results: CrmDictItem[] }>(`dictionaries/${kind}`);
}

export type CrmClientOption = {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  is_seller: boolean;
};

/** Krótka lista klientów (np. wybór właściciela oferty). */
export function listClients(
  params: Record<string, string | number | boolean | null | undefined> = {},
) {
  return crmFetch<{ results: CrmClientOption[]; count?: number }>("clients", {
    searchParams: { options: "1", ...params },
  });
}

export function uploadGalleryImage(
  propertyId: number,
  file: File,
  isMain = false,
) {
  const fd = new FormData();
  fd.append("file", file);
  if (isMain) fd.append("is_main", "1");
  return withUploadRetry(() =>
    crmFetch<CrmPropertyDetail["gallery"][number]>(
      `properties/${propertyId}/gallery`,
      { method: "POST", body: fd },
    ),
  );
}

export function patchGalleryItem(
  propertyId: number,
  galleryId: number,
  body: { is_main?: boolean; order_num?: number },
) {
  return crmFetch<CrmPropertyDetail["gallery"][number]>(
    `properties/${propertyId}/gallery/${galleryId}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export function deleteGalleryItem(propertyId: number, galleryId: number) {
  return crmFetch<void>(`properties/${propertyId}/gallery/${galleryId}`, {
    method: "DELETE",
  });
}

export function reorderGallery(propertyId: number, order: number[]) {
  return crmFetch<CrmPropertyDetail["gallery"]>(
    `properties/${propertyId}/gallery/reorder`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order }),
    },
  );
}

export function uploadDocument(
  propertyId: number,
  file: File,
  category: string,
  isPublic: boolean,
) {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("category", category);
  fd.append("is_public", isPublic ? "1" : "0");
  return withUploadRetry(() =>
    crmFetch<CrmPropertyDetail["documents"][number]>(
      `properties/${propertyId}/documents`,
      { method: "POST", body: fd },
    ),
  );
}

export function patchDocument(
  propertyId: number,
  docId: number,
  body: { category?: string; is_public?: boolean; name?: string },
) {
  return crmFetch<CrmPropertyDetail["documents"][number]>(
    `properties/${propertyId}/documents/${docId}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export function deleteDocument(propertyId: number, docId: number) {
  return crmFetch<void>(`properties/${propertyId}/documents/${docId}`, {
    method: "DELETE",
  });
}
