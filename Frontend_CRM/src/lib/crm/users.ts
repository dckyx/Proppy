/**
 * API zespołu / użytkowników CRM (/api/crm/users/...).
 */

import type { User, UserRole } from "@/types/user";
import { crmFetch } from "@/lib/crm/http";

/** Pola widoczne dla każdego członka zespołu. */
export type TeamUserPublic = Pick<
  User,
  "id" | "first_name" | "last_name" | "email" | "phone" | "photo_url" | "role"
> & {
  /** Stanowisko widoczne na stronie „Nasz zespół”. */
  position?: string;
};

/** Pełny rekord dla administratora. */
export type TeamUser = TeamUserPublic & {
  username?: string;
  is_active?: boolean;
  date_joined?: string;
  deleted_at?: string | null;
  /** Prywatny adres, na który trafiają dane logowania i przypomnienia hasła. */
  personal_email?: string;
  must_change_password?: boolean;
  /** Odpowiedź na utworzenie konta: czy wiadomość z danymi logowania wyszła. */
  email_sent?: boolean;
  /** Tylko gdy wiadomość nie wyszła: hasło do przekazania ręcznie. */
  temporary_password?: string;
};

type PaginatedTeamUsers = {
  count: number;
  results: TeamUser[];
};

export function listTeamUsers(
  params: {
    is_active?: boolean;
    include_deleted?: boolean;
    only_deleted?: boolean;
    role?: UserRole;
  } = {},
) {
  return crmFetch<PaginatedTeamUsers>("users", {
    searchParams: {
      is_active:
        params.is_active === undefined
          ? undefined
          : params.is_active
            ? "true"
            : "false",
      include_deleted: params.include_deleted ? "true" : undefined,
      only_deleted: params.only_deleted ? "true" : undefined,
      role: params.role,
    },
  });
}

export function inviteTeamUser(body: {
  email: string;
  personal_email: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  role?: UserRole;
}) {
  return crmFetch<TeamUser>("users/invite", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function updateTeamUser(
  id: number,
  body: Partial<{
    first_name: string;
    last_name: string;
    phone: string;
    position: string;
    role: UserRole;
    is_active: boolean;
    deleted_at: null;
    personal_email: string;
    /** Wymagane przy zmianie własnego prywatnego e-maila. */
    current_password: string;
  }>,
) {
  return crmFetch<TeamUser>(`users/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** Sposób przekazania ofert usuwanego agenta. */
export type OffboardBody =
  | { mode: "all"; agent?: number }
  | { mode: "individual"; assignments: Record<string, number> };

/** Usuwa konto razem z przepisaniem ofert innym agentom (jedna transakcja). */
export function offboardTeamUser(id: number, body: OffboardBody) {
  return crmFetch<{ deleted: number; reassigned: number }>(
    `users/${id}/offboard`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export function deleteTeamUser(id: number) {
  return crmFetch<void>(`users/${id}`, { method: "DELETE" });
}

export function uploadTeamUserPhoto(id: number, file: File) {
  const fd = new FormData();
  fd.append("file", file);
  return crmFetch<TeamUser>(`users/${id}/photo`, {
    method: "POST",
    body: fd,
  });
}

export function deleteTeamUserPhoto(id: number) {
  return crmFetch<TeamUser>(`users/${id}/photo`, { method: "DELETE" });
}
