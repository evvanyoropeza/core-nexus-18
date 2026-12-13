import { describe, expect, it } from "vitest";
import { validateLogoFile } from "../company-logo";
describe("company logo uploads", () => {
  it("accepts PNG and JPEG images", () => {
    expect(validateLogoFile({ type: "image/png", size: 1024 })).toBeNull();
    expect(validateLogoFile({ type: "image/jpeg", size: 1024 })).toBeNull();
    expect(validateLogoFile({ type: "text/html", size: 1024 })).not.toBeNull();
  });
  it("limits logos to 1 MB", () => {
    expect(validateLogoFile({ type: "image/png", size: 1024 * 1024 })).toBeNull();
    expect(validateLogoFile({ type: "image/png", size: 1024 * 1024 + 1 })).not.toBeNull();
  });
});