/** Zamiana błędów API (DRF) na komunikaty w interfejsie */

type FieldErrors = Record<string, string>;

type MappedApiError = {
  message: string;
  status: number;
  fieldErrors: FieldErrors;
};

function firstString(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (Array.isArray(value)) {
    for (const item of value) {
      const s = firstString(item);
      if (s) return s;
    }
  }
  return null;
}

/** Wyciąga detail, non_field_errors i błędy pól z odpowiedzi DRF */
export function mapApiErrorBody(
  body: unknown,
  status = 0,
  fallback = "Wystąpił błąd żądania.",
): MappedApiError {
  const fieldErrors: FieldErrors = {};
  let message = fallback;

  if (typeof body === "string" && body.trim()) {
    return { message: body.trim(), status, fieldErrors };
  }

  if (!body || typeof body !== "object") {
    if (status === 0) message = "Brak połączenia z serwerem.";
    else if (status === 401) message = "Sesja wygasła. Zaloguj się ponownie.";
    else if (status === 403) message = "Brak uprawnień.";
    else if (status === 404) message = "Nie znaleziono zasobu.";
    else if (status >= 500) message = "Błąd serwera. Spróbuj później.";
    return { message, status, fieldErrors };
  }

  const data = body as Record<string, unknown>;

  const detail = firstString(data.detail);
  if (detail) message = detail;

  const nonField =
    firstString(data.non_field_errors) || firstString(data.__all__);
  if (nonField) message = nonField;

  for (const [key, value] of Object.entries(data)) {
    if (key === "detail" || key === "non_field_errors" || key === "__all__") {
      continue;
    }
    const msg = firstString(value);
    if (msg) fieldErrors[key] = msg;
  }

  if (message === fallback && Object.keys(fieldErrors).length > 0) {
    message = Object.values(fieldErrors)[0] ?? fallback;
  }

  if (status === 0 && message === fallback) {
    message = "Brak połączenia z serwerem.";
  }

  return { message, status, fieldErrors };
}

/** Sprawdza, czy warto ponowić żądanie (błąd sieci, 5xx, 408 albo 429) */
export function isRetryableStatus(status: number): boolean {
  return status === 0 || status === 408 || status === 429 || status >= 500;
}

export function isOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}
