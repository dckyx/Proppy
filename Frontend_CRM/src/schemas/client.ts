import { z } from "zod";

export const clientFormSchema = z
  .object({
    first_name: z.string().trim().min(1, { error: "Imię jest wymagane" }).max(100),
    last_name: z.string().trim().min(1, { error: "Nazwisko jest wymagane" }).max(100),
    email: z
      .union([z.literal(""), z.string().email({ error: "Podaj prawidłowy adres e-mail" })])
      .optional(),
    phone: z.string().trim().max(20).optional(),
    address_city: z.string().trim().max(100, { error: "Miasto może mieć maks. 100 znaków" }).optional(),
    address_postal_code: z
      .string()
      .trim()
      .regex(/^(\d{2}-?\d{3})?$/, { error: "Podaj kod pocztowy w formacie 00-000" })
      .optional(),
    address_street: z.string().trim().max(150, { error: "Ulica może mieć maks. 150 znaków" }).optional(),
    address_house_number: z
      .string()
      .trim()
      .max(20, { error: "Numer domu może mieć maks. 20 znaków" })
      .optional(),
    is_buyer: z.boolean().default(false),
    is_seller: z.boolean().default(false),
    status: z.enum(["lead", "active", "inactive", "archived"]).default("lead"),
    assigned_agent: z.number().int().positive().nullable().optional(),
    notes: z.string().trim().max(5000).optional(),
  })
  .refine((data) => data.is_buyer || data.is_seller, {
    error: "Zaznacz rolę klienta: kupujący i/lub sprzedający",
    path: ["is_buyer"],
  });
