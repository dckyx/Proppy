/**
 * Klient panelu administratora platformy (przeglądarka): wywołania BFF + passkeye WebAuthn.
 * Token sesji siedzi w ciasteczku httpOnly - tu go nie ma.
 */

const BASE = "/api/platform-admin";

export type Domain = { id: number; domain: string; is_primary: boolean };
export type Agency = {
  id: number;
  name: string;
  schema_name: string;
  email: string;
  phone: string;
  nip: string;
  state: "active" | "suspended" | "deleted";
  is_demo: boolean;
  created_on: string | null;
  domains: Domain[];
  primary_domain: string | null;
  stats: { users?: number | null; properties?: number | null };
};
export type AuditEntry = {
  id: number;
  action: string;
  target: string;
  detail: string;
  ip: string | null;
  created_at: string;
};
export type Inquiry = {
  id: number;
  name: string;
  agency_name: string;
  email: string;
  phone: string;
  message: string;
  handled: boolean;
  created_at: string;
};
export type AgencyAdmin = {
  id: number;
  username: string;
  name: string;
  email: string;
  has_private_email: boolean;
  active: boolean;
  last_login: string | null;
};
export type AgencyUser = AgencyAdmin & {
  role: "admin" | "user" | string;
  is_owner: boolean;
  offers: number;
};
export type Overview = {
  agencies: number;
  suspended: number;
  deleted: number;
  domains: number;
  passkeys: number;
};
export type PlatformSettings = {
  signups_enabled: boolean;
  max_agencies: number;
  support_email: string;
  dns_target: string;
};
export type Passkey = {
  id: number;
  name: string;
  created_at: string;
  last_used_at: string | null;
};
export type NewAgency = {
  name: string;
  slug: string;
  custom_domain?: string;
  admin_email: string;
  admin_first_name?: string;
  admin_last_name?: string;
  phone?: string;
  nip?: string;
};
export type CreatedAgency = {
  agency: Agency;
  login_url: string;
  mailed: boolean;
  temp_password?: string;
};

export type DemoCredentials = {
  login_url: string;
  email: string;
  username: string;
  password: string;
};
export type DemoCreated = DemoCredentials & { agency: Agency };

export class AdminApiError extends Error {
  constructor(
    message: string,
    public status: number,
    /** Szczegółowe błędy (np. wiersze importu CSV). */
    public errors: string[] = [],
  ) {
    super(message);
  }
}

export async function call<T>(
  method: string,
  path: string,
  body?: unknown,
  headers?: Record<string, string>,
): Promise<T> {
  const res = await fetch(`${BASE}/${path}`, {
    method,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new AdminApiError(
      typeof data?.detail === "string"
        ? data.detail
        : "Operacja nie powiodła się.",
      res.status,
      Array.isArray(data?.errors) ? data.errors.map(String) : [],
    );
  }
  return data as T;
}

// --- WebAuthn -----------------------------------------------------------------

const fromB64 = (value: string): ArrayBuffer => {
  const pad = "=".repeat((4 - (value.length % 4)) % 4);
  const bin = atob((value + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0)).buffer;
};

const toB64 = (buffer: ArrayBuffer | null): string | undefined => {
  if (!buffer) return undefined;
  const bin = String.fromCharCode(...new Uint8Array(buffer));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

type Json = Record<string, unknown>;
type Ticketed = { ticket: string; options: Json };

export const passkeysSupported = () =>
  typeof window !== "undefined" && "PublicKeyCredential" in window;

const descriptors = (list: unknown) =>
  ((list as Json[] | undefined) ?? []).map((c) => ({
    ...(c as object),
    id: fromB64(c.id as string),
  })) as PublicKeyCredentialDescriptor[];

/** Prosi urządzenie o utworzenie klucza (potwierdzenie odciskiem palca) i pakuje wynik dla serwera. */
async function createCredential(options: Json) {
  const user = options.user as Json;
  const credential = (await navigator.credentials.create({
    publicKey: {
      ...(options as unknown as PublicKeyCredentialCreationOptions),
      challenge: fromB64(options.challenge as string),
      user: {
        ...(user as object),
        id: fromB64(user.id as string),
      } as PublicKeyCredentialUserEntity,
      excludeCredentials: descriptors(options.excludeCredentials),
    },
  })) as PublicKeyCredential | null;
  if (!credential) throw new AdminApiError("Anulowano.", 0);
  const response = credential.response as AuthenticatorAttestationResponse;
  return {
    id: credential.id,
    rawId: toB64(credential.rawId),
    type: credential.type,
    clientExtensionResults: credential.getClientExtensionResults(),
    response: {
      clientDataJSON: toB64(response.clientDataJSON),
      attestationObject: toB64(response.attestationObject),
      transports: response.getTransports?.() ?? [],
    },
  };
}

/** Prosi urządzenie o podpis wyzwania odciskiem palca. */
async function getCredential(options: Json) {
  const credential = (await navigator.credentials.get({
    publicKey: {
      ...(options as unknown as PublicKeyCredentialRequestOptions),
      challenge: fromB64(options.challenge as string),
      allowCredentials: descriptors(options.allowCredentials),
    },
  })) as PublicKeyCredential | null;
  if (!credential) throw new AdminApiError("Anulowano.", 0);
  const response = credential.response as AuthenticatorAssertionResponse;
  return {
    id: credential.id,
    rawId: toB64(credential.rawId),
    type: credential.type,
    clientExtensionResults: credential.getClientExtensionResults(),
    response: {
      clientDataJSON: toB64(response.clientDataJSON),
      authenticatorData: toB64(response.authenticatorData),
      signature: toB64(response.signature),
      userHandle: toB64(response.userHandle),
    },
  };
}

/**
 * Logowanie: krok 1 login i hasło, krok 2 odcisk palca. Przy pierwszym logowaniu (brak
 * zapisanego odcisku) serwer prosi urządzenie o jego zapisanie - w tym samym formularzu.
 */
export async function login(
  username: string,
  password: string,
  deviceName = "Moje urządzenie",
) {
  const start = await call<Ticketed & { enroll?: boolean }>(
    "POST",
    "login/start",
    { username, password },
  );
  if (start.enroll) {
    const credential = await createCredential(start.options);
    await call("POST", "login/enroll", {
      ticket: start.ticket,
      credential,
      name: deviceName,
    });
    return;
  }
  const credential = await getCredential(start.options);
  await call("POST", "login/verify", { ticket: start.ticket, credential });
}

/** Dodaje kolejny odcisk palca (np. drugie urządzenie) z aktywnej sesji. */
export async function addFingerprint(name: string) {
  const { ticket, options } = await call<Ticketed>(
    "POST",
    "passkey/register/options",
    {},
  );
  const credential = await createCredential(options);
  await call("POST", "passkey/register/verify", { ticket, credential, name });
}
