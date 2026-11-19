/**
 * Kontekst sesji użytkownika CRM po stronie klienta.
 *
 * Inicjalizacja z danych serwera (layout) ogranicza „mignięcie” UI;
 * odświeżanie przez /api/crm/auth/me, wylogowanie czyści stan i przekierowuje.
 */
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { displayName, hasRole, isAdmin, type AuthUser } from "@/lib/auth/types";
import type { UserRole } from "@/types";

type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
  isAdmin: boolean;
  hasRole: (roles: UserRole | UserRole[]) => boolean;
  displayName: string;
};

const AuthContext = createContext<AuthContextValue | null>(null);

type AuthProviderProps = {
  children: ReactNode;
  /** Użytkownik z layoutu serwerowego (mniej migotania przy hydratacji). */
  initialUser?: AuthUser | null;
};

export function AuthProvider({
  children,
  initialUser = null,
}: AuthProviderProps) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(initialUser);
  const [loading, setLoading] = useState(!initialUser);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/crm/auth/me", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!res.ok) {
        setUser(null);
        return;
      }
      setUser((await res.json()) as AuthUser);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/crm/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
    } finally {
      setUser(null);
      router.replace("/crm/login");
      router.refresh();
    }
  }, [router]);

  useEffect(() => {
    if (!initialUser) {
      void refresh();
    } else {
      setLoading(false);
    }
  }, [initialUser, refresh]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      refresh,
      logout,
      isAdmin: isAdmin(user),
      hasRole: (roles) => hasRole(user, roles),
      displayName: user ? displayName(user) : "",
    }),
    [user, loading, refresh, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}

/** Inny zapis hooka useAuth — wygodny import w komponentach CRM. */
export function useCurrentUser() {
  const { user, loading, isAdmin, hasRole, displayName, refresh, logout } =
    useAuth();
  return { user, loading, isAdmin, hasRole, displayName, refresh, logout };
}
