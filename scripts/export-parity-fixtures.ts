/**
 * Writes the fixtures the backend uses to prove its Java port of the design engine matches the frontend.
 * Run from the frontend repo:  bun scripts/export-parity-fixtures.ts
 * Output: ../backend/src/test/resources/parity/*.json
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { generateCatalog } from "../src/lib/data/catalogs";
import { createDefaultDesign } from "../src/lib/data/defaults";
import { mulberry32 } from "../src/lib/random/seeded";
import { surprise } from "../src/lib/random/surprise";
import { computeUniqueness } from "../src/lib/uniqueness/compute";
import type { BusinessType, DesignConfig } from "../src/types/store";

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, "../../backend/src/test/resources/parity");
mkdirSync(out, { recursive: true });
const write = (name: string, value: unknown) =>
  writeFileSync(resolve(out, name), `${JSON.stringify(value)}\n`, "utf8");

// mulberry32 sequences
write(
  "mulberry32.json",
  [1, 4121, 48213, 99999, 4294967295, 123456789].map((seed) => {
    const r = mulberry32(seed);
    return { seed, values: Array.from({ length: 8 }, () => r()) };
  }),
);

// default designs
const types: BusinessType[] = [
  "perfume-beauty",
  "fashion",
  "electronics",
  "food-grocery",
  "home-decor",
  "jewelry",
  "sports",
  "books-stationery",
  "kids-toys",
  "general",
];
write(
  "default-designs.json",
  types.flatMap((type) =>
    (["en", "fr", "ar"] as const).map((language) => ({
      type,
      language,
      design: createDefaultDesign(type, language, 48213),
    })),
  ),
);

// surprise: the 8 demo seeds with scope "all", plus every scope on a few seeds, plus one with "others"
const demos: [BusinessType, number][] = [
  ["perfume-beauty", 4121],
  ["fashion", 5290],
  ["electronics", 7314],
  ["food-grocery", 3188],
  ["home-decor", 6402],
  ["books-stationery", 8821],
  ["kids-toys", 2276],
  ["sports", 9153],
];
const cases: unknown[] = [];
const results: Record<string, DesignConfig> = {};
for (const [type, seed] of demos) {
  const input = createDefaultDesign(type, "en", 48213);
  const output = surprise(input, seed, "all", [], false);
  results[type] = output;
  cases.push({ type, language: "en", seed, scope: "all", arabic: false, input, others: [], output });
}
for (const scope of ["palette", "typography", "style", "components", "layout"] as const) {
  for (const seed of [11, 777, 31337]) {
    const input = createDefaultDesign("home-decor", "en", 48213);
    cases.push({
      type: "home-decor",
      language: "en",
      seed,
      scope,
      arabic: false,
      input,
      others: [],
      output: surprise(input, seed, scope, [], false),
    });
  }
}
{
  const input = createDefaultDesign("general", "en", 48213);
  const others = Object.values(results).slice(0, 4);
  cases.push({
    type: "general",
    language: "en",
    seed: 2026,
    scope: "all",
    arabic: false,
    input,
    others,
    output: surprise(input, 2026, "all", others, false),
  });
}
write("surprise.json", cases);

// uniqueness against the other demo designs
const designs = Object.values(results);
write(
  "uniqueness.json",
  designs.map((design, index) => ({
    design,
    others: designs.filter((_, i) => i !== index),
    score: computeUniqueness(
      design,
      designs.filter((_, i) => i !== index),
    ),
  })),
);

// catalogs
write(
  "catalogs.json",
  types.flatMap((type) =>
    (["en", "fr"] as const).flatMap((language) =>
      [8, 24].map((count) => {
        const colors: [string, string, string] = ["#30201e", "#9e4f54", "#f2e5dd"];
        const catalog = generateCatalog(type, language, 4121, count, colors);
        return {
          type,
          language,
          count,
          seed: 4121,
          colors,
          categories: catalog.categories.map((c) => ({ slug: c.slug, name: c.name })),
          products: catalog.products.map((p, index) => ({
            slug: p.slug,
            title: p.title,
            price: p.price,
            compareAtPrice: p.compareAtPrice,
            stock: p.stock,
            sku: p.sku,
            reviewCount: p.reviewCount,
            rating: p.rating,
            category: catalog.categories.findIndex((c) => c.id === p.categoryId),
            firstImage: p.images[0]?.src ?? null,
            index,
          })),
        };
      }),
    ),
  ),
);
console.log("parity fixtures written to", out);
