import { z } from "zod";

export const companySchema = z.object({
  name: z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres").max(120, "El nombre admite hasta 120 caracteres"),
  fiscalId: z.string().trim().max(30, "El identificador fiscal admite hasta 30 caracteres").transform((value) => value.toUpperCase()),
});