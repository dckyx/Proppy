/**
 * Pas tematyczny na długim profilu CRM — nagłówek grupy + kotwica do skoku z nawigacji.
 */
import type { ReactNode } from "react";

type ProfileBandProps = {
  id: string;
  title: string;
  subtitle?: string;
  children: ReactNode;
  className?: string;
};

export function ProfileBand({
  id,
  title,
  subtitle,
  children,
  className = "",
}: ProfileBandProps) {
  return (
    <section
      id={id}
      className={["scroll-mt-28 space-y-4", className].join(" ")}
    >
      <header className="border-b border-primary/10 pb-3">
        <h2 className="font-heading text-lg font-semibold text-foreground">
          {title}
        </h2>
        {subtitle ? (
          <p className="mt-0.5 max-w-2xl text-sm text-foreground/55">
            {subtitle}
          </p>
        ) : null}
      </header>
      {children}
    </section>
  );
}

type ProfileNavItem = { id: string; label: string };

type ProfileNavProps = {
  items: ProfileNavItem[];
};

/** Lepka nawigacja po pasmach profilu — skróty do sekcji bez scrollowania „na ślepo”. */
export function ProfileNav({ items }: ProfileNavProps) {
  return (
    <nav
      aria-label="Sekcje profilu"
      className="sticky top-0 z-20 -mx-1 overflow-x-auto rounded-agency border border-primary/10 bg-background/95 px-2 py-2 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-background/80"
    >
      <ul className="flex min-w-max gap-1">
        {items.map((item) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              className="inline-flex rounded-md px-3 py-1.5 text-xs font-medium text-foreground/65 transition hover:bg-primary/8 hover:text-primary"
            >
              {item.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
