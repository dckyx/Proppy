/**
 * Wspólna konfiguracja frontendu (zmienne środowiskowe).
 * Jedno miejsce na adres API, domenę główną i nazwy ciasteczek JWT.
 */

/** Origin Django widoczny z przeglądarki (publikowany port). */
export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

/**
 * Origin Django dla BFF / RSC (Docker: http://backend:8000).
 * Gdy ustawione — nie przepisywać hostname na subdomenę tenanta
 * (routing schematu idzie przez X-Tenant-Host).
 */
export const API_INTERNAL_URL =
  process.env.API_INTERNAL_URL ?? process.env.DJANGO_API_URL ?? API_URL;

export const ROOT_DOMAIN =
  process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost:3000";

/**
 * Adres panelu administratora platformy (domyślnie /admin, tylko na domenie głównej,
 * nigdzie nie linkowany). Zmienisz go w PLATFORM_ADMIN_PATH; ochroną jest passkey, nie adres.
 */
export const PLATFORM_ADMIN_PATH =
  (process.env.PLATFORM_ADMIN_PATH ?? "/admin").replace(/\/+$/, "") || "/admin";

/** Nazwy ciasteczek z tokenami CRM (ustawiane przez BFF logowania). */
export const AUTH_COOKIES = {
  access: process.env.AUTH_ACCESS_COOKIE ?? "crm_access_token",
  refresh: process.env.AUTH_REFRESH_COOKIE ?? "crm_refresh_token",
} as const;

/** Nagłówek, po którym Django wybiera schemat tenanta (biuro). */
export const TENANT_HOST_HEADER =
  process.env.NEXT_PUBLIC_TENANT_HEADER ?? "X-Tenant-Host";
