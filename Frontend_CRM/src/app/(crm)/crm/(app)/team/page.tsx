/**
 * Zespół biura — admin zarządza innymi; własny profil edytuje się z menu w prawym górnym rogu.
 */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useCurrentUser } from "@/components/crm/auth/AuthProvider";
import { CrmPageHeader } from "@/components/crm/CrmPageHeader";
import { UserPlus, Users } from "@/components/crm/icons";
import { CreateMemberWizard } from "@/components/crm/team/CreateMemberWizard";
import { EditMemberDialog } from "@/components/crm/team/EditMemberDialog";
import { RemoveMemberDialog } from "@/components/crm/team/RemoveMemberDialog";
import { AnimatePresence } from "motion/react";
import {
  DataTable,
  EmptyState,
  LoadingState,
  useToast,
} from "@/components/crm/ui";
import { isAdmin } from "@/lib/auth/types";
import { listTeamUsers, updateTeamUser, type TeamUser } from "@/lib/crm/users";
import type { UserRole } from "@/types/user";

type DeletedFilter = "active" | "include" | "only";

function initials(u: TeamUser) {
  return (
    u.first_name?.[0] ||
    u.last_name?.[0] ||
    u.email?.[0] ||
    "?"
  ).toUpperCase();
}

function fullName(u: TeamUser) {
  return [u.first_name, u.last_name].filter(Boolean).join(" ") || "-";
}

function Avatar({ user, size = "md" }: { user: TeamUser; size?: "sm" | "md" }) {
  const dim = size === "sm" ? "h-8 w-8 text-xs" : "h-10 w-10 text-sm";
  if (user.photo_url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={user.photo_url}
        alt=""
        className={`${dim} rounded-full object-cover`}
      />
    );
  }
  return (
    <span
      className={`flex ${dim} items-center justify-center rounded-full bg-primary/10 font-medium text-primary`}
    >
      {initials(user)}
    </span>
  );
}

function TeamSection({
  title,
  rows,
  admin,
  meId,
  onEdit,
  onRole,
  onToggleActive,
  onDelete,
  onRestore,
}: {
  title: string;
  rows: TeamUser[];
  admin: boolean;
  meId: number | undefined;
  onEdit: (u: TeamUser) => void;
  onRole: (id: number, role: UserRole) => void;
  onToggleActive: (u: TeamUser) => void;
  onDelete: (id: number) => void;
  onRestore: (id: number) => void;
}) {
  if (rows.length === 0) {
    return (
      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-primary">{title}</h2>
        <p className="text-xs text-foreground/45">Brak osób w tej grupie.</p>
      </div>
    );
  }

  if (!admin) {
    return (
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-primary">{title}</h2>
        <ul className="divide-y divide-primary/8 rounded-agency border border-primary/10 bg-background">
          {rows.map((r) => (
            <li
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
            >
              <div className="flex items-center gap-3">
                <Avatar user={r} size="sm" />
                <div>
                  <p className="text-sm font-medium text-primary">
                    {fullName(r)}
                    {r.id === meId ? (
                      <span className="ml-2 text-xs font-normal text-foreground/45">
                        (Ty)
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs text-foreground/50">{r.email}</p>
                  {r.phone ? (
                    <p className="text-xs text-foreground/45">{r.phone}</p>
                  ) : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <h2 className="text-sm font-semibold text-primary">{title}</h2>
      <DataTable
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          {
            key: "person",
            header: "Osoba",
            cell: (r) => (
              <div className="flex items-center gap-2">
                <Avatar user={r} size="sm" />
                <div>
                  <p className="text-sm font-medium text-primary">
                    {fullName(r)}
                    {r.id === meId ? (
                      <span className="ml-1 text-xs font-normal text-foreground/45">
                        (Ty)
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs text-foreground/50">{r.email}</p>
                  {r.phone ? (
                    <p className="text-xs text-foreground/45">{r.phone}</p>
                  ) : null}
                </div>
              </div>
            ),
          },
          {
            key: "username",
            header: "Login",
            cell: (r) => (
              <span className="text-xs text-foreground/60">
                {r.username || "-"}
              </span>
            ),
          },
          {
            key: "role",
            header: "Rola",
            cell: (r) =>
              r.deleted_at ? (
                <span className="text-xs text-foreground/45">-</span>
              ) : (
                <select
                  value={r.role}
                  onChange={(e) =>
                    void onRole(r.id, e.target.value as UserRole)
                  }
                  className="rounded-md border border-primary/15 bg-background px-2 py-1 text-xs"
                >
                  <option value="user">Agent</option>
                  <option value="admin">Admin</option>
                </select>
              ),
          },
          {
            key: "active",
            header: "Status",
            cell: (r) =>
              r.deleted_at ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/10 px-2.5 py-0.5 text-xs font-medium text-red-800">
                  <span
                    aria-hidden
                    className="h-1.5 w-1.5 rounded-full bg-current"
                  />
                  Usunięty
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => void onToggleActive(r)}
                  className={[
                    "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium transition hover:opacity-80",
                    r.is_active
                      ? "bg-emerald-500/15 text-emerald-800"
                      : "bg-foreground/8 text-foreground/50",
                  ].join(" ")}
                  title="Kliknij, aby zmienić status"
                >
                  <span
                    aria-hidden
                    className="h-1.5 w-1.5 rounded-full bg-current"
                  />
                  {r.is_active ? "Aktywny" : "Nieaktywny"}
                </button>
              ),
          },
          {
            key: "joined",
            header: "Dołączył",
            cell: (r) => (
              <span className="text-xs text-foreground/50">
                {r.date_joined
                  ? new Date(r.date_joined).toLocaleDateString("pl-PL")
                  : "-"}
              </span>
            ),
          },
          {
            key: "actions",
            header: "",
            cell: (r) => (
              <div className="flex flex-wrap items-center gap-2">
                {!r.deleted_at && r.id !== meId ? (
                  <button
                    type="button"
                    onClick={() => onEdit(r)}
                    className="text-xs text-primary hover:underline"
                  >
                    Edytuj
                  </button>
                ) : null}
                {r.deleted_at ? (
                  <button
                    type="button"
                    onClick={() => void onRestore(r.id)}
                    className="text-xs text-primary hover:underline"
                  >
                    Przywróć
                  </button>
                ) : r.id !== meId ? (
                  <button
                    type="button"
                    onClick={() => void onDelete(r.id)}
                    className="text-xs text-red-700/80 hover:text-red-700"
                  >
                    Usuń
                  </button>
                ) : null}
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}

function TeamPanel() {
  const { user: me } = useCurrentUser();
  const admin = isAdmin(me);
  const { error, success } = useToast();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<TeamUser[]>([]);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editing, setEditing] = useState<TeamUser | null>(null);
  const [removing, setRemoving] = useState<TeamUser | null>(null);
  const [deletedFilter, setDeletedFilter] = useState<DeletedFilter>("active");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listTeamUsers(
        admin
          ? {
              include_deleted: deletedFilter === "include",
              only_deleted: deletedFilter === "only",
            }
          : {},
      );
      setRows(data.results);
      setEditing((prev) => {
        if (!prev) return null;
        return data.results.find((r) => r.id === prev.id) ?? null;
      });
    } catch (e) {
      error(
        "Błąd",
        e instanceof Error ? e.message : "Nie udało się pobrać zespołu.",
      );
    } finally {
      setLoading(false);
    }
  }, [admin, deletedFilter, error]);

  useEffect(() => {
    void load();
  }, [load]);

  const admins = useMemo(() => rows.filter((r) => r.role === "admin"), [rows]);
  const agents = useMemo(() => rows.filter((r) => r.role !== "admin"), [rows]);

  async function onRole(id: number, next: UserRole) {
    try {
      await updateTeamUser(id, { role: next });
      void load();
    } catch (e) {
      error(
        "Błąd",
        e instanceof Error ? e.message : "Nie udało się zmienić roli.",
      );
    }
  }

  async function onToggleActive(user: TeamUser) {
    try {
      await updateTeamUser(user.id, { is_active: !user.is_active });
      void load();
    } catch (e) {
      error(
        "Błąd",
        e instanceof Error ? e.message : "Nie udało się zmienić statusu.",
      );
    }
  }

  function onDelete(id: number) {
    const target = rows.find((r) => r.id === id);
    if (target) setRemoving(target);
  }

  async function onRestore(id: number) {
    try {
      await updateTeamUser(id, { deleted_at: null, is_active: true });
      success("Przywrócono", "Konto z powrotem w zespole.");
      void load();
    } catch (e) {
      error(
        "Błąd",
        e instanceof Error ? e.message : "Nie udało się przywrócić.",
      );
    }
  }

  return (
    <section className="space-y-6">
      <CrmPageHeader
        title="Zespół"
        description={
          admin
            ? "Administratorzy i agenci: profile, role, zdjęcia i usunięte konta."
            : "Członkowie biura. Możesz edytować tylko swój profil."
        }
        icon={Users}
        actions={
          admin ? (
            <button
              type="button"
              onClick={() => setInviteOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-agency bg-primary px-3 py-1.5 text-xs font-medium text-background"
            >
              <UserPlus size={14} strokeWidth={1.75} aria-hidden />
              Nowy użytkownik
            </button>
          ) : null
        }
      />

      {admin ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-foreground/50">Usunięci:</span>
          {(
            [
              ["active", "Ukryj"],
              ["include", "Pokaż razem"],
              ["only", "Tylko usunięci"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setDeletedFilter(value)}
              className={[
                "rounded-md px-2.5 py-1 font-medium transition",
                deletedFilter === value
                  ? "bg-primary text-background"
                  : "bg-primary/8 text-primary hover:bg-primary/12",
              ].join(" ")}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      <AnimatePresence>
        {inviteOpen && admin ? (
          <CreateMemberWizard
            onClose={() => setInviteOpen(false)}
            onCreated={() => void load()}
          />
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {editing ? (
          <EditMemberDialog
            key={editing.id}
            user={editing}
            admin={admin}
            self={editing.id === me?.id}
            onClose={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              void load();
            }}
            onRemove={() => {
              setRemoving(editing);
              setEditing(null);
            }}
          />
        ) : null}
      </AnimatePresence>

      {loading ? (
        <LoadingState label="Ładowanie zespołu…" />
      ) : rows.length === 0 ? (
        <EmptyState
          title="Brak użytkowników"
          description={
            admin
              ? "Dodaj pierwszego agenta do biura."
              : "Lista zespołu jest pusta."
          }
          icon={Users}
        />
      ) : (
        <div className="space-y-8">
          <TeamSection
            title={`Administratorzy (${admins.length})`}
            rows={admins}
            admin={admin}
            meId={me?.id}
            onEdit={setEditing}
            onRole={onRole}
            onToggleActive={onToggleActive}
            onDelete={onDelete}
            onRestore={onRestore}
          />
          <TeamSection
            title={`Agenci (${agents.length})`}
            rows={agents}
            admin={admin}
            meId={me?.id}
            onEdit={setEditing}
            onRole={onRole}
            onToggleActive={onToggleActive}
            onDelete={onDelete}
            onRestore={onRestore}
          />
        </div>
      )}
      <AnimatePresence>
        {removing ? (
          <RemoveMemberDialog
            key={removing.id}
            user={removing}
            onClose={() => setRemoving(null)}
            onDone={() => {
              if (editing?.id === removing.id) setEditing(null);
              setRemoving(null);
              void load();
            }}
          />
        ) : null}
      </AnimatePresence>
    </section>
  );
}

export default function CrmTeamPage() {
  return <TeamPanel />;
}
