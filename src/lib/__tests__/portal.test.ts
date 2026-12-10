import { describe, expect, it } from "vitest";
import { agreedPrice, fulfillmentPct, portalRequestSchema } from "../portal";

describe("portal B2B", () => {
  it("calcula el porcentaje entregado", () => {
    expect(fulfillmentPct(10, 8)).toBe(80);
    expect(fulfillmentPct(0, 0)).toBe(0);
    expect(fulfillmentPct(5, 9)).toBe(100);
  });
  it("aplica el descuento comercial al precio pactado", () => {
    expect(agreedPrice(100, 10)).toBe(90);
    expect(agreedPrice(100, 0)).toBe(100);
  });
  it("rechaza solicitudes sin productos", () => {
    expect(portalRequestSchema.safeParse({ token: "x".repeat(20), items: [] }).success).toBe(false);
  });
});
