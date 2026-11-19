import { z } from "zod";

/** Zgodne z modelem Lead w Django i POST /api/public/leads/. */
export const leadCreateSchema = z
  .object({
    property: z.number().int().positive(),
    name: z.string().trim().min(2, { error: "Podaj imię i nazwisko" }).max(255),
    email: z
      .string()
      .trim()
      .email({ error: "Podaj prawidłowy e-mail" })
      .or(z.literal(""))
      .optional(),
    phone: z.string().trim().max(20).optional().or(z.literal("")),
    message: z.string().trim().max(2000).optional().or(z.literal("")),
    turnstile_token: z.string().optional(),
  })
  .refine((v) => Boolean(v.email) || Boolean(v.phone), {
    message: "Podaj e-mail lub telefon",
    path: ["email"],
  });
