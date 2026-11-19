import type { ReactNode } from "react";
import { labelTextClass } from "@/components/crm/ui/form";

type FormFieldProps = {
  label: string;
  /** Krótka podpowiedź pod polem (np. format danych). */
  hint?: string;
  /** Komunikat błędu — wyświetlany pod polem na czerwono. */
  error?: string | null;
  className?: string;
  children: ReactNode;
};

/**
 * Etykieta + pole + podpowiedź / błąd.
 * `<label>` obejmuje pole, więc kliknięcie w tekst ustawia fokus w polu.
 */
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
