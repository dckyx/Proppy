/** Małe kontrolki do ustawień: pola, przełączniki i przyciski z ikonami */
"use client";

import { Switch } from "@/components/ui/Switch";

export const inputClass =
  "w-full rounded-agency border border-primary/15 bg-background px-2.5 py-1.5 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20";

export const BACKGROUND_SWATCH: Record<string, string> = {
  none: "bg-background border border-dashed border-foreground/25",
  soft: "bg-primary/10",
  primary: "bg-primary",
  dark: "bg-secondary",
  accent: "bg-accent",
};

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="space-y-1.5">
      <span className="text-xs text-foreground/55">{label}</span>
      <div className="flex rounded-md bg-primary/[0.05] p-0.5">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            aria-pressed={value === o.value}
            className={[
              "flex-1 rounded px-2 py-1 text-xs transition",
              value === o.value
                ? "bg-background font-medium text-primary shadow-sm"
                : "text-foreground/55 hover:text-primary",
            ].join(" ")}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between text-sm text-foreground/75">
      {label}
      <Switch
        checked={checked}
        onChange={onChange}
        label={label}
        size="sm"
        onClass="bg-sky-600"
      />
    </label>
  );
}

export function IconButton({
  label,
  onClick,
  disabled,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={[
        "rounded-md p-1.5 transition disabled:opacity-35",
        danger
          ? "text-red-600/70 hover:bg-red-500/10 hover:text-red-700"
          : "text-foreground/55 hover:bg-primary/5 hover:text-primary",
      ].join(" ")}
    >
      {children}
    </button>
  );
}
