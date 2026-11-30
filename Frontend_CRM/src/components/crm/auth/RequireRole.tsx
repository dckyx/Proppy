/** Pokazuje fragmenty interfejsu tylko użytkownikom z odpowiednią rolą */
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

/** Wersja RequireRole tylko dla roli admin */
export function RequireAdmin({ children, fallback }: RequireAdminProps) {
  return (
    <RequireRole roles="admin" fallback={fallback}>
      {children}
    </RequireRole>
  );
}
