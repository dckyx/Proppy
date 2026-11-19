/**
 * Warunkowe renderowanie fragmentów UI wg roli użytkownika.
 *
 * Superuser traktowany jak posiadający wymaganą rolę; podczas ładowania sesji nic nie pokazuje.
 */
"use client";

import type { ReactNode } from "react";
import { useCurrentUser } from "@/components/crm/auth/AuthProvider";
import type { UserRole } from "@/types";

type RequireRoleProps = {
  roles: UserRole | UserRole[];
  children: ReactNode;
  fallback?: ReactNode;
};

function RequireRole({ roles, children, fallback = null }: RequireRoleProps) {
  const { user, loading, hasRole } = useCurrentUser();

  if (loading) return null;
  if (!user || !hasRole(roles)) return <>{fallback}</>;
  return <>{children}</>;
}

type RequireAdminProps = {
  children: ReactNode;
  fallback?: ReactNode;
};

/** Wariant RequireRole wyłącznie dla roli admin. */
export function RequireAdmin({ children, fallback }: RequireAdminProps) {
  return (
    <RequireRole roles="admin" fallback={fallback}>
      {children}
    </RequireRole>
  );
}
