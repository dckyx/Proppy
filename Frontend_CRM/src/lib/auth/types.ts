/** Typ użytkownika CRM i proste sprawdzanie ról */

import type { User, UserRole } from "@/types";

/** Użytkownik z /api/auth/me/ i z odpowiedzi logowania */
export type AuthUser = Pick<
  User,
  | "id"
  | "email"
  | "first_name"
  | "last_name"
  | "role"
  | "photo_url"
  | "is_active"
> & {
  username?: string;
  is_superuser?: boolean;
  phone?: string | null;
  position?: string;
  must_change_password?: boolean;
  is_owner?: boolean;
  personal_email?: string;
  date_joined?: string;
  email_notify_appointments?: boolean;
  email_notify_leads?: boolean;
};

export function displayName(user: AuthUser): string {
  const full = `${user.first_name} ${user.last_name}`.trim();
  return full || user.email || user.username || "Użytkownik";
}

export function isAdmin(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  return user.role === "admin" || Boolean(user.is_superuser);
}

/** Właściciel biura (albo operator platformy), bo tylko on nadaje uprawnienia */
export function isOwner(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  return Boolean(user.is_owner) || Boolean(user.is_superuser);
}

export function hasRole(
  user: AuthUser | null | undefined,
  roles: UserRole | UserRole[],
): boolean {
  if (!user) return false;
  if (user.is_superuser) return true;
  const list = Array.isArray(roles) ? roles : [roles];
  return list.includes(user.role);
}
