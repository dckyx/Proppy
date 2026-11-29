import type { ReactNode } from "react";

type SectionCardProps = {
  title: string;
  subtitle?: string;
  /** Element po prawej stronie nagłówka, np. przycisk. */
  action?: ReactNode;
  className?: string;
  children: ReactNode;
};

/** Biała karta z nagłówkiem — podstawowy blok układu formularzy CRM. */
export function SectionCard({
  title,
  subtitle,
  action,
  className = "",
  children,
}: SectionCardProps) {
  return (
    <section
      className={[
        "animate-fade-in rounded-agency border border-primary/10 bg-background p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]",
        className,
      ].join(" ")}
    >
      <header className="mb-4 flex items-start justify-between gap-3 border-b border-primary/8 pb-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-foreground">{title}</h2>
          {subtitle ? (
            <p className="mt-0.5 text-xs text-foreground/50">{subtitle}</p>
          ) : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </header>
      {children}
    </section>
  );
}
