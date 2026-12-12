import { z } from "zod";

export const portalTokenSchema = z.object({ token: z.string().min(16).max(128) });

export const portalRequestSchema = z.object({
  token: z.string().min(16).max(128),
  note: z.string().trim().max(1000).default(""),
  items: z
    .array(z.object({ product_id: z.string().uuid(), quantity: z.number().positive().max(1_000_000) }))
    .min(1, "Agrega al menos un producto")
    .max(100, "Máximo 100 productos por solicitud"),
});

/** Porcentaje entregado de una orden (0-100), redondeado. */
export function fulfillmentPct(ordered: number, fulfilled: number): number {
  if (!ordered || ordered <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((fulfilled / ordered) * 100)));
}

/** Precio pactado: precio de lista menos el descuento comercial del cliente. */
export function agreedPrice(listPrice: number, discountPct: number): number {
  const pct = Math.min(100, Math.max(0, discountPct));
  return Math.round(listPrice * (1 - pct / 100) * 100) / 100;
}

export type PortalData = {
  ok: true;
  currency: string;
  tenant: { name: string; logo_url: string | null } | null;
  customer: { name: string; legal_name: string | null; price_list: string; commercial_discount_pct: number; credit_days: number };
  orders: Array<{ id: string; folio: string; status: string; issue_date: string; expected_delivery_date: string | null; payment_due_date: string | null; total: number; currency: string; ordered: number; fulfilled: number }>;
  quotations: Array<{ id: string; folio: string; status: string; issue_date: string; valid_until?: string | null; total: number; currency: string; portal_request: boolean }>;
  products: Array<{ id: string; sku: string; name: string; unit: string; list_price: number; price: number; available: boolean }>;
};
