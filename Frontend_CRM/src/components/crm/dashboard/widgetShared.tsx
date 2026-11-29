import Link from "next/link";
import type { LucideIcon } from "@/components/crm/icons";

export function WidgetShell({
  title,
  subtitle,
  href,
  linkLabel,
  children,
  editing,
  onRemove,
}: {
  title: string;
  subtitle?: string;
  href?: string;
  linkLabel?: string;
  children: React.ReactNode;
  editing?: boolean;
  onRemove?: () => void;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-agency border border-primary/10 bg-background shadow-sm">
      <div className="flex shrink-0 items-start justify-between gap-2 border-b border-primary/10 px-3 py-2.5 sm:px-4">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-foreground">
            {title}
          </h3>
          {subtitle ? (
            <p className="mt-0.5 truncate text-xs text-foreground/50">
              {subtitle}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {href && linkLabel && !editing ? (
            <Link
              href={href}
              className="text-xs font-medium text-primary hover:underline"
            >
              {linkLabel}
            </Link>
          ) : null}
          {editing && onRemove ? (
            <button
              type="button"
              onClick={onRemove}
              className="rounded px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
            >
              Usuń
            </button>
          ) : null}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
    </div>
  );
}

export function WidgetEmpty({
  title,
  description,
  icon: Icon,
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-4 py-8 text-center">
      {Icon ? (
        <Icon
          size={20}
          strokeWidth={1.5}
          className="text-foreground/30"
          aria-hidden
        />
      ) : null}
      <p className="text-sm text-foreground/55">{title}</p>
      {description ? (
        <p className="max-w-xs text-xs text-foreground/40">{description}</p>
      ) : null}
    </div>
  );
}

export function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

export function endOfToday() {
  const d = new Date();
  d.setHours(23, 59, 59, 999);
  return d;
}

export function endOfWeek() {
  const d = startOfToday();
  d.setDate(d.getDate() + 7);
  d.setHours(23, 59, 59, 999);
  return d;
}
