import type { ReactNode } from "react";

/** Gotowe kolory znaczników; dla statusów można podać własne klasy (`className`). */
const TONES = {
  neutral: "bg-foreground/8 text-foreground/65",
  info: "bg-sky-500/10 text-sky-900",
  success: "bg-emerald-500/10 text-emerald-800",
  warning: "bg-amber-500/15 text-amber-900",
  danger: "bg-red-500/10 text-red-800",
  violet: "bg-violet-500/10 text-violet-800",
  accent: "bg-accent/25 text-primary",
} as const;

export type BadgeTone = keyof typeof TONES;

type BadgeProps = {
  children: ReactNode;
  tone?: BadgeTone;
  /** Gdy podane, zastępuje kolor z `tone` (np. wynik funkcji `clientStatusTone`). */
  className?: string;
  /** Kropka przed tekstem — wyraźniej sygnalizuje stan (status). */
  dot?: boolean;
};

export function Badge({
  children,
  tone = "neutral",
  className,
  dot,
}: BadgeProps) {
  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium",
        className ?? TONES[tone],
      ].join(" ")}
    >
      {dot ? (
        <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />
      ) : null}
      {children}
    </span>
  );
}
