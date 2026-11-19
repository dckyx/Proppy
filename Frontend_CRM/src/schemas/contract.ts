import { z } from "zod";
import type {
  ContractFormErrors,
  ContractFormState,
} from "@/components/crm/contracts/ContractForm";

/** Formularz umowy — zgodny z modelem AgencyContract / API CRM. */
export const contractFormSchema = z
  .object({
    client: z.number().int().positive({ error: "Wybierz klienta" }),
    property: z.number().int().positive().nullable().optional(),
    contract_type: z.enum(["exclusive", "open", "rent", "other"]),
    client_role: z.enum(["buyer", "seller"]),
    commission_type: z.enum(["percent", "fixed"]),
    commission_value: z.number().positive({ error: "Podaj wartość prowizji" }),
    start_date: z.string().min(1, { error: "Podaj datę zawarcia" }),
    end_date: z.string().nullable().optional().or(z.literal("")),
  })
  .refine((data) => data.client_role !== "seller" || Boolean(data.property), {
    error: "Umowa sprzedaży dotyczy konkretnej nieruchomości",
    path: ["property"],
  })
  .refine(
    (data) =>
      data.commission_type !== "percent" || data.commission_value <= 100,
    {
      error: "Prowizja procentowa nie może przekraczać 100%",
      path: ["commission_value"],
    },
  )
  .refine(
    (data) => {
      if (!data.end_date) return true;
      return data.end_date >= data.start_date;
    },
    {
      error: "Data zakończenia musi być późniejsza niż zawarcia",
      path: ["end_date"],
    },
  );

/** Sprawdza formularz; zwraca błędy pól (pusty obiekt = poprawny). */
export function validateContractForm(form: ContractFormState): ContractFormErrors {
  const parsed = contractFormSchema.safeParse({
    client: form.client ? Number(form.client) : NaN,
    property: form.property ? Number(form.property) : null,
    contract_type: form.contract_type,
    client_role: form.client_role,
    commission_type: form.commission_type,
    commission_value: Number(form.commission_value),
    start_date: form.start_date,
    end_date: form.end_date || "",
  });
  if (parsed.success) return {};
  const errors: ContractFormErrors = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path[0] as keyof ContractFormState;
    if (key && !errors[key]) errors[key] = issue.message;
  }
  return errors;
}
