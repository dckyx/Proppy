/**
 * Klient HTTP do Django (API tenanta).
 *
 * Wysyła Host tenanta w nagłówkach, żeby django-tenants
 * wiedział, którego biura dotyczy żądanie.
 */

import {
  API_INTERNAL_URL,
  API_URL,
  AUTH_COOKIES,
  TENANT_HOST_HEADER,
} from "@/lib/core/config";
import { mapApiErrorBody } from "@/lib/core/api-errors";
import { clientIpHeaders } from "@/lib/core/client-ip";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: unknown,
    readonly fieldErrors: Record<string, string> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type ApiMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

type ApiRequestOptions = {
  method?: ApiMethod;
  /** Treść: obiekt → JSON, albo FormData (upload). */
  body?: unknown;
  /** Domyślnie true — dołącza JWT z ciasteczka (jeśli jest). */
  auth?: boolean;
  /** Jawny token (np. zaraz po logowaniu). */
  token?: string | null;
  /** Cache Next.js (RSC). false = zawsze świeże dane. */
  revalidate?: number | false;
  tags?: string[];
  searchParams?: Record<string, string | number | boolean | null | undefined>;
  headers?: Record<string, string>;
};

/** Origin Django dla hosta frontu (biuro-a.localhost:3000 → :8000). */
function apiOrigin(tenantHost: string): string {
  // Docker / API_INTERNAL_URL: trzymaj hostname serwisu (backend),
  // schemat tenanta wybiera middleware po X-Tenant-Host.
  if (process.env.API_INTERNAL_URL || process.env.DJANGO_API_URL) {
    return new URL(API_INTERNAL_URL).origin;
  }
  const api = new URL(API_URL);
  const hostname = tenantHost.split(":")[0]?.toLowerCase() ?? "";
  if (hostname && hostname !== "localhost" && hostname !== "127.0.0.1") {
    api.hostname = hostname;
  }
  return api.origin;
}

function tenantHostname(tenantHost: string): string {
  return tenantHost.split(":")[0] ?? tenantHost;
}

function buildUrl(
  tenantHost: string,
  path: string,
  searchParams?: ApiRequestOptions["searchParams"],
): string {
  const base = `${apiOrigin(tenantHost)}${path.startsWith("/") ? path : `/${path}`}`;
  if (!searchParams) return base;

  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (value === null || value === undefined || value === "") continue;
    qs.set(key, String(value));
  }
  const query = qs.toString();
  return query ? `${base}?${query}` : base;
}

/** Odczyt JWT z httpOnly cookie (tylko po stronie serwera). */
async function readAccessToken(): Promise<string | null> {
  try {
    const { cookies } = await import("next/headers");
    const jar = await cookies();
    return jar.get(AUTH_COOKIES.access)?.value ?? null;
  } catch {
    return null;
  }
}

async function resolveToken(
  auth: boolean,
  explicit?: string | null,
): Promise<string | null> {
  if (!auth) return null;
  if (explicit !== undefined) return explicit;
  return readAccessToken();
}

/**
 * Surowa odpowiedź Django (np. plik PDF) — bez parsowania JSON.
 * Używane przez trasy, które przekazują pliki do przeglądarki.
 */
export async function apiFetchRaw(
  tenantHost: string,
  path: string,
  accessToken: string,
): Promise<Response> {
  const hostname = tenantHostname(tenantHost);
  return fetch(buildUrl(tenantHost, path), {
    cache: "no-store",
    headers: {
      ...(await clientIpHeaders()),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      [TENANT_HOST_HEADER]: hostname,
      "X-Forwarded-Host": hostname,
    },
  });
}

/** Główne zapytanie do API tenanta. */
export async function apiRequest<T>(
  tenantHost: string,
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const {
    method = "GET",
    body,
    auth = true,
    token,
    revalidate,
    tags,
    searchParams,
    headers: extraHeaders,
  } = options;

  const hostname = tenantHostname(tenantHost);
  const url = buildUrl(tenantHost, path, searchParams);
  const accessToken = await resolveToken(auth, token);

  const headers: Record<string, string> = {
    Accept: "application/json",
    [TENANT_HOST_HEADER]: hostname,
    "X-Forwarded-Host": hostname,
    ...(await clientIpHeaders()),
    ...extraHeaders,
  };

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  let payload: BodyInit | undefined;
  if (body !== undefined && body !== null) {
    if (body instanceof FormData) {
      payload = body;
    } else {
      headers["Content-Type"] = "application/json";
      payload = JSON.stringify(body);
    }
  }

  // POST/PATCH nie mogą brać starego GET z cache Next (ten sam URL).
  const isMutation = method !== "GET";
  const cacheInit: RequestInit & {
    next?: { revalidate?: number | false; tags?: string[] };
  } = {};

  if (isMutation || revalidate === 0 || revalidate === false) {
    cacheInit.cache = "no-store";
  } else if (revalidate !== undefined || tags) {
    cacheInit.next = {
      ...(revalidate !== undefined ? { revalidate } : {}),
      ...(tags ? { tags } : {}),
    };
  }

  const res = await fetch(url, {
    method,
    headers,
    body: payload,
    ...cacheInit,
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text) as unknown;
    } catch {
      data = text;
    }
  }

  if (!res.ok) {
    const mapped = mapApiErrorBody(
      data,
      res.status,
      `API ${method} ${path} → ${res.status}`,
    );
    throw new ApiError(mapped.message, res.status, data, mapped.fieldErrors);
  }

  return data as T;
}

export function apiGet<T>(
  tenantHost: string,
  path: string,
  options?: Omit<ApiRequestOptions, "method" | "body">,
): Promise<T> {
  return apiRequest<T>(tenantHost, path, { ...options, method: "GET" });
}

export function apiPost<T>(
  tenantHost: string,
  path: string,
  body?: unknown,
  options?: Omit<ApiRequestOptions, "method" | "body">,
): Promise<T> {
  return apiRequest<T>(tenantHost, path, { ...options, method: "POST", body });
}
