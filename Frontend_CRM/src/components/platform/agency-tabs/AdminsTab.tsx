/** Zakładka "Administratorzy" w panelu biura */
"use client";

import { KeyRound, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { call, type Agency, type AgencyUser } from "@/lib/platform/platform-admin";
import { useAdmin } from "../context";
import {
  Badge,
  Button,
  CopyButton,
  Skeleton,
  inputCls,
  useConfirm,
  useNow,
  timeAgo,
  useToast,
} from "../ui";

export function AdminsTab({ agency }: { agency: Agency }) {
  const { fail } = useAdmin();
  const toast = useToast();
  const confirm = useConfirm();
  const now = useNow();
  const [users, setUsers] = useState<AgencyUser[] | null>(null);
  const [revealed, setRevealed] = useState<string | null>(null);
  // usuwany użytkownik ma oferty, więc wybieramy, kto je przejmie
  const [removing, setRemoving] = useState<AgencyUser | null>(null);
  const [heir, setHeir] = useState("");

  const load = useCallback(() => {
    call<AgencyUser[]>("GET", `agencies/${agency.id}/users`)
      .then(setUsers)
      .catch(fail);
  }, [agency.id, fail]);
  useEffect(load, [load]);

  async function reset(u: AgencyUser) {
    const ok = await confirm({
      title: "Nowe hasło tymczasowe?",
      message: `Użytkownik ${u.username} dostanie nowe hasło tymczasowe i będzie musiał ustawić własne. Obecne hasło przestanie działać.`,
      confirmLabel: "Ustaw nowe hasło",
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await call<{ mailed: boolean; temp_password?: string }>(
        "POST",
        `agencies/${agency.id}/admins/${u.id}/reset-password`,
        {},
      );
      if (res.mailed)
        toast.ok("Hasło tymczasowe wysłano na prywatny e-mail użytkownika.");
      else setRevealed(res.temp_password ?? null);
    } catch (err) {
      fail(err);
    }
  }

  async function setRole(u: AgencyUser, role: "admin" | "user") {
    const ok = await confirm({
      title:
        role === "admin"
          ? "Nadać uprawnienia administratora?"
          : "Odebrać uprawnienia administratora?",
      message:
        role === "admin"
          ? `${u.name || u.username} dostanie pełny dostęp administratora w CRM tego biura.`
          : `${u.name || u.username} straci dostęp administratora i zostanie zwykłym agentem.`,
      confirmLabel: role === "admin" ? "Nadaj" : "Odbierz",
      danger: role !== "admin",
    });
    if (!ok) return;
    try {
      await call("PATCH", `agencies/${agency.id}/users/${u.id}`, { role });
      toast.ok(
        role === "admin"
          ? "Nadano administratora."
          : "Odebrano administratora.",
      );
      load();
    } catch (err) {
      fail(err);
    }
  }

  async function remove(u: AgencyUser, heirId?: string) {
    try {
      await call(
        "DELETE",
        `agencies/${agency.id}/users/${u.id}`,
        heirId ? { mode: "all", agent: Number(heirId) } : {},
      );
      toast.ok("Konto usunięte.");
      setRemoving(null);
      setHeir("");
      load();
    } catch (err) {
      fail(err);
    }
  }

  async function askRemove(u: AgencyUser) {
    if (u.offers > 0) {
      setRemoving(u);
      setHeir("");
      return;
    }
    const ok = await confirm({
      title: "Usunąć konto?",
      message: `Konto ${u.name || u.username} zostanie usunięte od razu, bez potwierdzenia e-mailem.`,
      confirmLabel: "Usuń konto",
      danger: true,
    });
    if (ok) await remove(u);
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-stone-500">
        Uprawnienia administratora nadaje i odbiera tylko superadmin, tutaj.
        Admin biura w CRM nie może zmieniać ról ani usuwać kont.
      </p>
      {users === null ? (
        <Skeleton className="h-20 w-full" />
      ) : users.length === 0 ? (
        <p className="text-sm text-stone-500">
          Brak użytkowników w tym biurze.
        </p>
      ) : (
        <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200 dark:divide-white/5 dark:border-white/10">
          {users.map((u) => (
            <li
              key={u.id}
              className="flex flex-wrap items-center justify-between gap-3 px-3 py-3 text-sm"
            >
              <div className="min-w-0">
                <p className="font-medium">
                  {u.name || u.username}{" "}
                  <span className="font-normal text-stone-500">
                    @{u.username}
                  </span>{" "}
                  <Badge tone={u.role === "admin" ? "green" : "stone"}>
                    {u.is_owner
                      ? "Właściciel"
                      : u.role === "admin"
                        ? "Admin"
                        : "Agent"}
                  </Badge>
                </p>
                <p className="truncate text-xs text-stone-500">
                  {u.email || "brak e-maila"} · ostatnie logowanie:{" "}
                  {u.last_login ? timeAgo(u.last_login, now) : "nigdy"}
                  {u.offers ? ` · ofert: ${u.offers}` : ""}
                  {!u.has_private_email ? " · brak prywatnego e-maila" : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {!u.is_owner ? (
                  <Button
                    size="sm"
                    onClick={() =>
                      setRole(u, u.role === "admin" ? "user" : "admin")
                    }
                  >
                    {u.role === "admin" ? "Odbierz admina" : "Nadaj admina"}
                  </Button>
                ) : null}
                {u.role === "admin" ? (
                  <Button size="sm" onClick={() => reset(u)}>
                    <KeyRound className="h-3.5 w-3.5" /> Nowe hasło
                  </Button>
                ) : null}
                {!u.is_owner ? (
                  <Button size="sm" onClick={() => askRemove(u)}>
                    <Trash2 className="h-3.5 w-3.5" /> Usuń
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      {removing ? (
        <div className="space-y-3 rounded-xl border border-red-500/30 bg-red-500/5 p-4 text-sm">
          <p>
            {removing.name || removing.username} ma {removing.offers} ofert.
            Wybierz, kto je przejmie. Konto zostanie usunięte od razu.
          </p>
          <select
            value={heir}
            onChange={(e) => setHeir(e.target.value)}
            className={inputCls}
            aria-label="Kto przejmuje oferty"
          >
            <option value="">Wybierz agenta…</option>
            {(users ?? [])
              .filter((x) => x.id !== removing.id && x.active)
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name || x.username}
                </option>
              ))}
          </select>
          <div className="flex gap-2">
            <Button
              size="sm"
              onClick={() => remove(removing, heir)}
              disabled={!heir}
            >
              Usuń konto i przekaż oferty
            </Button>
            <Button size="sm" onClick={() => setRemoving(null)}>
              Anuluj
            </Button>
          </div>
        </div>
      ) : null}
      {revealed ? (
        <div className="space-y-2 rounded-xl bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200">
          <p>
            Nie wysłano maila (brak prywatnego adresu lub błąd). Przekaż hasło
            ręcznie. Pokazane tylko teraz:
          </p>
          <div className="flex items-center justify-between rounded-lg bg-white/60 px-3 py-2 dark:bg-black/20">
            <code className="font-mono">{revealed}</code>
            <CopyButton value={revealed} label="Kopiuj hasło" />
          </div>
        </div>
      ) : null}
    </div>
  );
}
