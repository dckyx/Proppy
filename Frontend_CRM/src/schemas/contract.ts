import { z } from "zod";
import type {
  ContractFormErrors,
  ContractFormState,
} from "@/components/crm/contracts/ContractForm";

/** Formularz umowy */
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

/** Dozwolone pliki umów: tylko PDF, JPG i PNG (jak w backendzie) */
export const CONTRACT_FILE_ACCEPT = ".pdf,.jpg,.jpeg,.png";
export const CONTRACT_FILE_MAX_BYTES = 25 * 1024 * 1024;
const CONTRACT_FILE_EXT = new Set([".pdf", ".jpg", ".jpeg", ".png"]);

/** Zwraca komunikat błędu dla niedozwolonego pliku umowy albo null */
export function validateContractFile(file: File | null): string | null {
  if (!file) return null;
  const dot = file.name.lastIndexOf(".");
  const ext = dot >= 0 ? file.name.slice(dot).toLowerCase() : "";
  if (!CONTRACT_FILE_EXT.has(ext)) {
    return "Dozwolone formaty umowy: PDF, JPG, PNG.";
  }
  if (file.size === 0) return "Pusty plik.";
  if (file.size > CONTRACT_FILE_MAX_BYTES) {
    return "Plik za duży (max 25 MB).";
  }
  return null;
}

/** Sprawdza formularz i zwraca błędy pól (pusty obiekt oznacza, że wszystko jest dobrze) */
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
  const fileError = validateContractFile(form.file);
  if (parsed.success) return fileError ? { file: fileError } : {};
  const errors: ContractFormErrors = {};
  if (fileError) errors.file = fileError;
  for (const issue of parsed.error.issues) {
    const key = issue.path[0] as keyof ContractFormState;
    if (key && !errors[key]) errors[key] = issue.message;
  }
  return errors;
}
