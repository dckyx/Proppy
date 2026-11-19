import { z } from "zod";

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, { error: "Podaj e-mail lub login" }),
  password: z
    .string()
    .min(1, { error: "Podaj hasło" }),
  turnstile_token: z.string().optional(),
});
