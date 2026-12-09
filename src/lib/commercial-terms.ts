import { z } from "zod";
export const PRICE_LIST_LABELS = { public: "Público", wholesale: "Mayoreo", distributor: "Distribuidor" } as const;
export const priceListSchema = z.enum(["public", "wholesale", "distributor"]);
export function paymentTerms(days: number) { return days === 0 ? "Contado" : `Crédito ${days} días`; }
export function paymentDueDate(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10);
}
export const publicResponseSchema = z.object({
  token: z.string().min(16).max(128), action: z.enum(["accepted", "adjustment"]),
  name: z.string().trim().min(2, "Escribe tu nombre completo").max(120),
  note: z.string().trim().max(2000).default(""),
}).refine((v) => v.action !== "adjustment" || v.note.length >= 5, { message: "Describe los ajustes solicitados", path: ["note"] });
export function publicResponseAllowed(q: { status: string; valid_until: string | null; approval_status: string; approved_discount_pct: number | null; discount_pct: number }, items: { discount_pct: number }[], today: string) {
  const max = Math.max(Number(q.discount_pct), ...items.map((i) => Number(i.discount_pct)), 0);
  return q.status === "sent" && items.length > 0 && (!q.valid_until || q.valid_until >= today) &&
    (max <= 15 || (q.approval_status === "approved" && Number(q.approved_discount_pct ?? 0) >= max));
}
