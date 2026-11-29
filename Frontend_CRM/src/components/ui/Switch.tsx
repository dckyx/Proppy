/**
 * Przełącznik (role="switch"). Kolory przez klasy, żeby pasował do panelu CRM,
 * strony biura i strony platformy; domyślnie kolor główny biura.
 */
"use client";

type SwitchProps = {
  checked: boolean;
  onChange: (next: boolean) => void;
  /** Nazwa dla czytników ekranu (gdy etykieta nie jest obok). */
  label?: string;
  disabled?: boolean;
  size?: "sm" | "md";
  /** Tło włączonego przełącznika. */
  onClass?: string;
  /** Tło wyłączonego przełącznika. */
  offClass?: string;
  className?: string;
};

export function Switch({
  checked,
  onChange,
  label,
  disabled,
  size = "md",
  onClass = "bg-primary",
  offClass = "bg-foreground/25",
  className = "",
}: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={[
        "relative shrink-0 rounded-full transition-colors motion-reduce:transition-none",
        size === "sm" ? "h-5 w-9" : "h-6 w-11",
        "disabled:cursor-not-allowed disabled:opacity-50",
        checked ? onClass : offClass,
        className,
      ].join(" ")}
    >
      <span
        aria-hidden
        className={[
          "absolute top-0.5 rounded-full bg-white shadow transition-all motion-reduce:transition-none",
          size === "sm" ? "h-4 w-4" : "h-5 w-5",
          checked ? (size === "sm" ? "left-[1.125rem]" : "left-[1.375rem]") : "left-0.5",
        ].join(" ")}
      />
    </button>
  );
}
