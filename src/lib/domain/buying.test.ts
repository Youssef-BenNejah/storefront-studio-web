import { describe, expect, it } from "vitest";
import { createDefaultDraft } from "@/lib/data/defaults";
import { withAvailableMode } from "./buying";

describe("withAvailableMode", () => {
  const domain = createDefaultDraft("perfume-beauty", "en").domain;
  const bought = { ...domain, name: "rose.com", mode: "bought-through-platform" as const };

  it("sends a draft that picked buying back to connecting, and keeps its name", () => {
    expect(withAvailableMode(bought, false)).toEqual({ ...bought, mode: "bought-elsewhere" });
  });
  it("changes nothing when buying is on, or was not picked", () => {
    expect(withAvailableMode(bought, true)).toBe(bought);
    expect(withAvailableMode(domain, false)).toBe(domain);
  });
});
