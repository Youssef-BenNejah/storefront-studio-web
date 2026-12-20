import { describe, expect, it } from "vitest";
import { generateCatalog, loadRealCatalog } from "@/lib/data/catalogs";
import { buildStore, createDefaultDraft } from "@/lib/data/defaults";
import { recolorSeed } from "./reference";

const art = (colors: [string, string, string], src?: string) => ({
  kind: "sports" as const,
  variant: 0,
  view: 0,
  colors,
  ...(src ? { src } : {}),
});

describe("catalog seed from the API", () => {
  it("repaints generated art with the draft's palette and leaves uploaded images alone", () => {
    const old: [string, string, string] = ["#000", "#111", "#222"];
    const next: [string, string, string] = ["#a", "#b", "#c"];
    const seed = recolorSeed(
      {
        categories: [{ id: "cat-1", art: art(old) }],
        products: [{ id: "prod-1", images: [art(old), art(old, "https://x/y.jpg")] }],
      },
      next,
    );
    expect(seed.categories[0]!.art.colors).toEqual(next);
    expect(seed.products[0]!.images[0]!.colors).toEqual(next);
    expect(seed.products[0]!.images[1]!.colors).toEqual(old);
  });

  it("copes with an empty or malformed answer", () => {
    expect(recolorSeed(null, ["#a", "#b", "#c"])).toEqual({ categories: [], products: [] });
  });

  it("buildStore uses the server's catalog when it is given one", () => {
    const draft = createDefaultDraft("sports", "en");
    const store = buildStore(draft, "s1", "", "live", { categories: [], products: [] });
    expect(store.catalog.products).toHaveLength(0);
  });

  it("the offline catalog loads on demand and then supplies real products", async () => {
    const before = generateCatalog("sports", "en", 1, 8);
    await loadRealCatalog();
    const after = generateCatalog("sports", "en", 1, 8);
    expect(after.products).toHaveLength(8);
    expect(after.products[0]!.title).not.toBe(before.products[0]!.title);
  });
});
