/** Wspólna konfiguracja frontendu (zmienne środowiskowe) */

/** Adres Django widoczny z przeglądarki (opublikowany port) */
export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

/** Adres Django dla serwera Next.js (w Dockerze http://backend:8000) */
export const API_INTERNAL_URL =
  process.env.API_INTERNAL_URL ?? process.env.DJANGO_API_URL ?? API_URL;

export const ROOT_DOMAIN =
  process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost:3000";

/** Adres panelu administratora platformy */
export const PLATFORM_ADMIN_PATH =
  (process.env.PLATFORM_ADMIN_PATH ?? "/admin").replace(/\/+$/, "") || "/admin";

/** Nazwy ciasteczek z tokenami CRM (ustawia je logowanie na serwerze Next.js) */
export const AUTH_COOKIES = {
  access: process.env.AUTH_ACCESS_COOKIE ?? "crm_access_token",
  refresh: process.env.AUTH_REFRESH_COOKIE ?? "crm_refresh_token",
} as const;

/** Nagłówek, po którym Django wybiera biuro */
export const TENANT_HOST_HEADER =
  process.env.NEXT_PUBLIC_TENANT_HEADER ?? "X-Tenant-Host";
