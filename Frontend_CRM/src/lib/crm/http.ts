/** Wspólny klient HTTP panelu CRM */

import { mapApiErrorBody } from "@/lib/core/api-errors";

/** Błąd zwrócony przez API */
export class CrmApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: unknown,
    readonly fieldErrors: Record<string, string> = {},
  ) {
    super(message);
    this.name = "CrmApiError";
  }
}

type SearchParams = Record<
  string,
  string | number | boolean | null | undefined
>;

type CrmFetchInit = RequestInit & { searchParams?: SearchParams };

/** Składa adres `/api/crm/<ścieżka>?<parametry>` bez ukośnika na końcu */
function buildUrl(path: string, searchParams?: SearchParams): string {
  let url = path.startsWith("/") ? path : `/api/crm/${path}`;
  if (!url.startsWith("/api/crm")) {
    url = `/api/crm/${url.replace(/^\//, "")}`;
  }

  const [base, existingQuery] = url.split("?");
  const clean = base.length > 1 ? base.replace(/\/+$/, "") : base;

  const query = new URLSearchParams(existingQuery || "");
  for (const [key, value] of Object.entries(searchParams ?? {})) {
    if (value === null || value === undefined || value === "") continue;
    query.set(key, String(value));
  }

  const queryString = query.toString();
  return queryString ? `${clean}?${queryString}` : clean;
}

/** Odpowiedź może być pusta, JSON-em albo zwykłym tekstem */
async function readBody(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** Wysyła żądanie do API CRM i zwraca odczytaną odpowiedź */
export async function crmFetch<T>(
  path: string,
  { searchParams, ...init }: CrmFetchInit = {},
): Promise<T> {
  const url = buildUrl(path, searchParams);

  let res: Response;
  try {
    res = await fetch(url, {
      credentials: "same-origin",
      cache: "no-store",
      ...init,
    });
  } catch {
    throw new CrmApiError(mapApiErrorBody(null, 0).message, 0);
  }

  if (res.status === 204) return undefined as T;

  const data = await readBody(res);

  if (!res.ok) {
    const fallback = `CRM ${init.method || "GET"} ${url} → ${res.status}`;
    const mapped = mapApiErrorBody(data, res.status, fallback);
    throw new CrmApiError(mapped.message, res.status, data, mapped.fieldErrors);
  }

  return data as T;
}
