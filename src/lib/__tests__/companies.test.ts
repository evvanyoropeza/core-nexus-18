import { describe, expect, it } from "vitest";
import { companySchema } from "../companies";

describe("Datos de nueva empresa", () => {
  it("acepta una empresa sin RFC", () => {
    expect(companySchema.parse({ name: "Filial Norte", fiscalId: "" })).toEqual({ name: "Filial Norte", fiscalId: "" });
  });
  it("rechaza nombres vacíos y normaliza el identificador fiscal", () => {
    expect(companySchema.safeParse({ name: "  ", fiscalId: "" }).success).toBe(false);
    expect(companySchema.parse({ name: "  Filial Norte  ", fiscalId: " abc123 " })).toEqual({ name: "Filial Norte", fiscalId: "ABC123" });
  });
});