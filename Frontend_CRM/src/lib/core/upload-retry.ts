/**
 * Upload z ponawianiem przy błędzie sieci / 5xx oraz blokadą w trybie offline.
 */

import {
  isOffline,
  isRetryableStatus,
  mapApiErrorBody,
} from "@/lib/core/api-errors";

class UploadError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: unknown,
  ) {
    super(message);
    this.name = "UploadError";
  }
}

type RetryOptions = {
  retries?: number;
  delayMs?: number;
};

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * Wykonuje `fn` z ponowieniami. `fn` powinno rzucać obiekt z `status` albo Error.
 */
export async function withUploadRetry<T>(
  fn: () => Promise<T>,
  opts: RetryOptions = {},
): Promise<T> {
  if (isOffline()) {
    throw new UploadError(
      "Brak połączenia z siecią. Spróbuj ponownie po jego przywróceniu.",
      0,
    );
  }

  const retries = opts.retries ?? 2;
  const delayMs = opts.delayMs ?? 700;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (e) {
      lastError = e;
      const status =
        e && typeof e === "object" && "status" in e
          ? Number((e as { status: number }).status)
          : 0;
      const retryable = isRetryableStatus(status) || status === 0;
      if (!retryable || attempt === retries) break;
      if (isOffline()) {
        throw new UploadError(
          "Utracono połączenie podczas wysyłania pliku.",
          0,
        );
      }
      await sleep(delayMs * (attempt + 1));
    }
  }

  if (lastError instanceof UploadError) throw lastError;
  if (lastError instanceof Error) {
    const status =
      lastError && "status" in lastError
        ? Number((lastError as { status: number }).status)
        : 0;
    const body =
      lastError && "body" in lastError
        ? (lastError as { body: unknown }).body
        : undefined;
    const mapped = mapApiErrorBody(body, status, lastError.message);
    throw new UploadError(mapped.message, status, body);
  }
  throw new UploadError("Nie udało się wgrać pliku.", 0);
}
