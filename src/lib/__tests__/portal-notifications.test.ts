import { describe, expect, it } from "vitest";
import { buildNotifications } from "../notifications";

const quotation = { id: "b2b-1", folio: "COT-B2B", approval_status: "not_required", approval_requested_at: null,
  updated_at: "2026-12-12T07:00:00Z", created_at: "2026-12-12T06:00:00Z", portal_request: true, status: "draft", created_by: "seller-1" };
const sources = { quotations: [quotation], products: [], orders: [] };
describe("solicitudes del portal en campanita", () => {
  it("avisa al administrador y al vendedor responsable de la solicitud", () => {
    expect(buildNotifications("admin", sources).map((n) => n.key)).toEqual(["portal:b2b-1:2026-12-12T06:00:00Z"]);
    expect(buildNotifications("sales", sources, "seller-1").map((n) => n.entityId)).toEqual(["b2b-1"]);
  });
  it("no muestra solicitudes a otro vendedor ni a almacén", () => {
    expect(buildNotifications("sales", sources, "seller-2")).toEqual([]);
    expect(buildNotifications("warehouse", sources)).toEqual([]);
  });
  it("retira el aviso cuando la cotización sale de borrador", () => {
    expect(buildNotifications("admin", { ...sources, quotations: [{ ...quotation, status: "sent" }] })).toEqual([]);
  });
});