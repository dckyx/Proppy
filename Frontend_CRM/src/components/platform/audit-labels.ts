/** Opisy i kategorie zdarzeń dziennika */
export type AuditGroup = "login" | "agency" | "domain" | "config";

export const AUDIT: Record<
  string,
  {
    label: string;
    group: AuditGroup;
    tone: "green" | "amber" | "red" | "indigo" | "stone";
  }
> = {
  login: { label: "Zalogowano do panelu", group: "login", tone: "green" },
  login_failed: { label: "Nieudane logowanie", group: "login", tone: "red" },
  login_locked: { label: "Zablokowano logowanie (3 próby)", group: "login", tone: "red" },
  login_blocked: { label: "Odrzucono logowanie w trakcie blokady", group: "login", tone: "red" },
  logout: { label: "Wylogowano", group: "login", tone: "stone" },
  fingerprint_added: {
    label: "Dodano odcisk palca",
    group: "login",
    tone: "indigo",
  },
  fingerprint_removed: {
    label: "Usunięto odcisk palca",
    group: "login",
    tone: "amber",
  },
  password_changed: {
    label: "Zmieniono hasło administratora",
    group: "login",
    tone: "amber",
  },
  agency_created: { label: "Utworzono biuro", group: "agency", tone: "green" },
  agency_updated: {
    label: "Zmieniono dane biura",
    group: "agency",
    tone: "indigo",
  },
  agency_suspended: {
    label: "Zawieszono biuro",
    group: "agency",
    tone: "amber",
  },
  agency_resumed: { label: "Wznowiono biuro", group: "agency", tone: "green" },
  agency_deleted: { label: "Usunięto biuro", group: "agency", tone: "red" },
  agency_restored: {
    label: "Przywrócono biuro",
    group: "agency",
    tone: "green",
  },
  admin_password_reset: {
    label: "Reset hasła administratora biura",
    group: "agency",
    tone: "amber",
  },
  user_role_change: {
    label: "Zmiana uprawnień użytkownika biura",
    group: "agency",
    tone: "amber",
  },
  user_delete: {
    label: "Usunięcie konta użytkownika biura",
    group: "agency",
    tone: "red",
  },
  demo_created: {
    label: "Utworzono biuro demo",
    group: "agency",
    tone: "green",
  },
  agency_entered: {
    label: "Wejście do CRM biura",
    group: "agency",
    tone: "indigo",
  },
  demo_reseeded: {
    label: "Przywrócono dane demo",
    group: "agency",
    tone: "indigo",
  },
  demo_password_reset: {
    label: "Nowe hasło biura demo",
    group: "agency",
    tone: "amber",
  },
  demo_converted: {
    label: "Zakończono demo (biuro przekazane klientowi)",
    group: "agency",
    tone: "green",
  },
  domain_added: { label: "Dodano domenę", group: "domain", tone: "green" },
  domain_verified: {
    label: "Potwierdzono własność domeny",
    group: "domain",
    tone: "green",
  },
  domain_primary: {
    label: "Zmieniono domenę główną",
    group: "domain",
    tone: "indigo",
  },
  domain_removed: { label: "Usunięto domenę", group: "domain", tone: "amber" },
  settings_changed: {
    label: "Zmieniono konfigurację platformy",
    group: "config",
    tone: "indigo",
  },
};

export const auditInfo = (action: string) =>
  AUDIT[action] ?? {
    label: action,
    group: "config" as AuditGroup,
    tone: "stone" as const,
  };
