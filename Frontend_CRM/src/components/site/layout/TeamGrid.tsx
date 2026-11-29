/** Karty zespołu biura — używane przez moduł „Zespół” (strona „Nasz zespół” i inne). */
import { Mail, Phone } from "lucide-react";
import type { TeamMember } from "@/lib/site/tenant";
import type { ModuleSize } from "@/lib/site/layout";

function positionLabel(m: TeamMember, pl: boolean) {
  return (
    m.position ||
    (m.role === "admin"
      ? pl
        ? "Zarząd biura"
        : "Management"
      : pl
        ? "Agent nieruchomości"
        : "Real estate agent")
  );
}

function Avatar({ m, className }: { m: TeamMember; className: string }) {
  const name = `${m.first_name} ${m.last_name}`.trim();
  if (m.photo_url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={m.photo_url}
        alt={name}
        className={`${className} rounded-full object-cover ring-4 ring-primary/10`}
      />
    );
  }
  return (
    <span
      className={`${className} flex items-center justify-center rounded-full bg-primary/10 font-heading font-semibold text-primary ring-4 ring-primary/5`}
    >
      {(m.first_name || m.last_name).charAt(0).toUpperCase()}
    </span>
  );
}

export function TeamGrid({
  team,
  size,
  pl,
  showContacts = true,
  emptyText,
}: {
  team: TeamMember[];
  size: ModuleSize;
  pl: boolean;
  showContacts?: boolean;
  emptyText: string;
}) {
  if (team.length === 0) {
    return <p className="text-sm text-foreground/55">{emptyText}</p>;
  }

  // Mały: kompaktowa lista (awatar + imię + stanowisko).
  if (size === "small") {
    return (
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {team.map((m) => (
          <li key={m.id} className="flex items-center gap-3">
            <Avatar m={m} className="h-12 w-12 shrink-0 text-base" />
            <span className="min-w-0 leading-tight">
              <span className="block truncate font-medium text-primary">
                {m.first_name} {m.last_name}
              </span>
              <span className="block truncate text-xs text-foreground/55">
                {positionLabel(m, pl)}
              </span>
            </span>
          </li>
        ))}
      </ul>
    );
  }

  const large = size === "large";
  return (
    <ul
      className={
        large
          ? "grid gap-6 sm:grid-cols-2"
          : "grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
      }
    >
      {team.map((m) => (
        <li
          key={m.id}
          className={`flex flex-col items-center rounded-agency border border-primary/10 bg-background text-center shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${large ? "p-8" : "p-6"}`}
        >
          <Avatar
            m={m}
            className={large ? "h-32 w-32 text-4xl" : "h-24 w-24 text-3xl"}
          />
          <p
            className={`mt-4 font-heading font-semibold text-primary ${large ? "text-xl" : "text-lg"}`}
          >
            {m.first_name} {m.last_name}
          </p>
          <p className="text-xs font-medium uppercase tracking-wider text-accent">
            {positionLabel(m, pl)}
          </p>
          {showContacts ? (
            <div className="mt-4 space-y-1.5 text-sm text-foreground/65">
              {m.phone ? (
                <a
                  href={`tel:${m.phone}`}
                  className="flex items-center justify-center gap-2 hover:text-primary"
                >
                  <Phone size={14} aria-hidden /> {m.phone}
                </a>
              ) : null}
              {m.email ? (
                <a
                  href={`mailto:${m.email}`}
                  className="flex items-center justify-center gap-2 break-all hover:text-primary"
                >
                  <Mail size={14} aria-hidden /> {m.email}
                </a>
              ) : null}
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
