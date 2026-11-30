/** Wspólne stany interfejsu dla zapytań, które chwilę trwają (pulpit) */
"use client";

export function PanelLoading({ label = "Ładowanie…" }: { label?: string }) {
  return (
    <p
      className="py-8 text-sm text-foreground/50"
      role="status"
      aria-live="polite"
    >
      {label}
    </p>
  );
}

export function PanelError({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      className="rounded-agency border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
      role="alert"
    >
      <p>{message}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-2 text-sm font-medium underline underline-offset-2"
        >
          Spróbuj ponownie
        </button>
      ) : null}
    </div>
  );
}

export function PanelEmpty({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-agency border border-dashed border-primary/20 px-4 py-8 text-center text-sm text-foreground/50">
      {children}
    </div>
  );
}

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: { id: T; label: string }[];
  onChange: (next: T) => void;
  ariaLabel: string;
}) {
  return (
    <div
      className="inline-flex rounded-agency border border-primary/15 bg-background p-0.5"
      role="group"
      aria-label={ariaLabel}
    >
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.id)}
            className={[
              "rounded-[calc(var(--agency-radius)-2px)] px-3 py-1.5 text-xs font-medium",
              active
                ? "bg-primary text-background"
                : "text-foreground/60 hover:text-primary",
            ].join(" ")}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
