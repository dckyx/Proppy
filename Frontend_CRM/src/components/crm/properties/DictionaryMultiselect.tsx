"use client";

/** Wielokrotny wybór pozycji ze słownika (ogrzewanie, media itd.). */

import type { CrmDictItem } from "@/lib/crm/properties";

type DictionaryMultiselectProps = {
  label: string;
  options: CrmDictItem[];
  value: number[];
  onChange: (ids: number[]) => void;
  disabled?: boolean;
};

export function DictionaryMultiselect({
  label,
  options,
  value,
  onChange,
  disabled,
}: DictionaryMultiselectProps) {
  const selected = new Set(value);

  function toggle(id: number) {
    if (selected.has(id)) {
      onChange(value.filter((x) => x !== id));
    } else {
      onChange([...value, id]);
    }
  }

  return (
    <fieldset disabled={disabled} className="space-y-2">
      <legend className="text-sm font-medium text-foreground">{label}</legend>
      {options.length === 0 ? (
        <p className="text-xs text-foreground/45">Brak pozycji w słowniku.</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {options.map((opt) => {
            const on = selected.has(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => toggle(opt.id)}
                className={[
                  "rounded-md border px-2.5 py-1.5 text-xs font-medium transition",
                  on
                    ? "border-primary bg-primary text-background"
                    : "border-primary/15 bg-background text-foreground/70 hover:border-primary/35",
                ].join(" ")}
              >
                {opt.name}
              </button>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}
