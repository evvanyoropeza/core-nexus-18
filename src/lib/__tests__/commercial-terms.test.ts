import { describe, expect, it } from "vitest";
import { paymentDueDate, paymentTerms, publicResponseAllowed, publicResponseSchema } from "../commercial-terms";
import { buildNotifications } from "../notifications";
const q = { status: "sent", valid_until: "2026-12-31", approval_status: "not_required", approved_discount_pct: null, discount_pct: 0 };
const items = [{ discount_pct: 0 }];
describe("Condiciones comerciales", () => {
  it("contado vence el día de emisión", () => { expect(paymentDueDate("2026-12-09", 0)).toBe("2026-12-09"); expect(paymentTerms(0)).toBe("Contado"); });
  it.each([15, 30, 60])("crédito de %i días", (days) => { expect(paymentDueDate("2026-12-09", days)).toBe(({15:"2026-12-24",30:"2027-01-08",60:"2027-02-07"} as Record<number,string>)[days]); });
});
describe("Respuestas públicas", () => {
  it("solo cotizaciones enviadas admiten respuestas", () => { expect(publicResponseAllowed(q, items, "2026-12-09")).toBe(true); for (const status of ["draft", "accepted", "rejected", "expired", "converted"]) expect(publicResponseAllowed({ ...q, status }, items, "2026-12-09")).toBe(false); });
  it("cotizaciones vencidas no admiten respuestas", () => { expect(publicResponseAllowed(q, items, "2027-01-01")).toBe(false); });
  it("no admite aceptación sin conceptos", () => { expect(publicResponseAllowed(q, [], "2026-12-09")).toBe(false); });
  it("descuento superior a 15 requiere aprobación suficiente", () => { expect(publicResponseAllowed({ ...q, discount_pct: 16 }, items, "2026-12-09")).toBe(false); expect(publicResponseAllowed({ ...q, discount_pct: 16, approval_status: "approved", approved_discount_pct: 16 }, items, "2026-12-09")).toBe(true); expect(publicResponseAllowed({ ...q, discount_pct: 17, approval_status: "approved", approved_discount_pct: 16 }, items, "2026-12-09")).toBe(false); });
  it("descuento de línea superior a 15 también exige aprobación", () => { expect(publicResponseAllowed(q, [{discount_pct:16}], "2026-12-09")).toBe(false); });
  it("solicitar ajustes requiere observaciones", () => { expect(publicResponseSchema.safeParse({ token:"x".repeat(43), action:"adjustment", name:"Cliente", note:"" }).success).toBe(false); });
  it("aceptar requiere nombre", () => { expect(publicResponseSchema.safeParse({ token:"x".repeat(43), action:"accepted", name:"" }).success).toBe(false); });
});
describe("Avisos de respuesta", () => {
 const sources = { quotations: [{id:"q", folio:"C001",approval_status:"not_required",approval_requested_at:null,updated_at:"2026-12-09",public_response:"accepted",public_response_at:"2026-12-09",status:"accepted",created_by:"seller"}], products:[], orders:[] };
 it("administrador recibe respuestas", () => { expect(buildNotifications("admin", sources)).toHaveLength(1); });
 it("ventas recibe únicamente las propias", () => { expect(buildNotifications("sales", sources, "seller")).toHaveLength(1); expect(buildNotifications("sales", sources, "other")).toHaveLength(0); });
 it("almacén no recibe respuestas comerciales", () => { expect(buildNotifications("warehouse", sources)).toHaveLength(0); });
 it("el aviso de aceptación se resuelve al crear orden", () => { expect(buildNotifications("admin", {...sources,orders:[{id:"o",folio:"OV1",status:"fulfilled",updated_at:"2026-12-09",quotation_id:"q"}]})).toHaveLength(0); });
});
