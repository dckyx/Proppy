import type { ReactNode } from "react";
import { labelTextClass } from "@/components/crm/ui/form";

type FormFieldProps = {
  label: string;
  hint?: string;
  error?: string | null;
  className?: string;
  children: ReactNode;
};

/** Podpis, pole i podpowiedź albo błąd */
export function FormField({
  label,
  hint,
  error,
  className = "",
  children,
}: FormFieldProps) {
  return (
    <label className={["block", className].join(" ")}>
      <span className={labelTextClass}>{label}</span>
      {children}
      {error ? (
        <span role="alert" className="mt-1 block text-xs text-red-600">
          {error}
        </span>
      ) : hint ? (
        <span className="mt-1 block text-xs text-foreground/45">{hint}</span>
      ) : null}
    </label>
  );
}
