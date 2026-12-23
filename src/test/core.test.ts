import { describe, expect, it } from "vitest";
import { contrastRatio, fixContrast, passesAA, readableContrast } from "@/lib/design/contrast";
import { computeUniqueness } from "@/lib/uniqueness/compute";
import { factors, totalCombinations } from "@/lib/uniqueness/combinations";
import { mulberry32, pick } from "@/lib/random/seeded";
import { surprise, enforceCohesion } from "@/lib/random/surprise";
import { calculateCart } from "@/lib/commerce/cart";
import { dnsRecords, validateDomain } from "@/lib/domain/validators";
import { migrateStudioState } from "@/store/useStudioStore";
import { createDefaultDraft, buildStore, clampSlogan } from "@/lib/data/defaults";
import {
  hashPassword,
  verifyPassword,
  passwordStrength,
  generatePassword,
} from "@/lib/auth/password";
import { buildZip, exportConfig } from "@/lib/export/zip";
import type { CartLine, Discount, Product } from "@/types/store";

describe("contrast", () => {
  it("computes the WCAG ratio for black on white as 21", () =>
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 1));
  it("is symmetric", () =>
    expect(contrastRatio("#336699", "#ffffff")).toBeCloseTo(
      contrastRatio("#ffffff", "#336699"),
      5,
    ));
  it("flags a failing pair and passes a good one", () => {
    expect(passesAA("#aaaaaa", "#ffffff")).toBe(false);
    expect(passesAA("#222222", "#ffffff")).toBe(true);
  });
  it("picks a readable text colour for dark and light backgrounds", () => {
    expect(readableContrast("#111111")).toBe("#ffffff");
    expect(readableContrast("#fafafa")).toBe("#111111");
  });
  it("fixContrast returns a passing foreground", () =>
    expect(passesAA(fixContrast("#bbbbbb", "#ffffff"), "#ffffff")).toBe(true));
});

describe("seeded random", () => {
  it("is deterministic for the same seed", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
  it("differs across seeds and stays in [0,1)", () => {
    const a = mulberry32(1)();
    const b = mulberry32(2)();
    expect(a).not.toBe(b);
    for (let i = 0, r = mulberry32(9); i < 200; i += 1) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
  it("pick is stable per seed", () =>
    expect(pick(mulberry32(7), ["a", "b", "c", "d"])).toBe(
      pick(mulberry32(7), ["a", "b", "c", "d"]),
    ));
  it("surprise(seed) is reproducible", () => {
    const base = createDefaultDraft("fashion", "en").design;
    expect(surprise(base, 1234, "all")).toEqual(surprise(base, 1234, "all"));
  });
  it("surprise keeps text readable (AA) on its background", () => {
    const base = createDefaultDraft("jewelry", "en").design;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const d = surprise(base, seed, "all");
      expect(passesAA(d.palette.text, d.palette.background)).toBe(true);
      expect(passesAA(d.palette.primaryContrast, d.palette.primary)).toBe(true);
    }
  });
  it("cohesion enforcement is idempotent", () => {
    const d = surprise(createDefaultDraft("sports", "en").design, 99, "all");
    expect(enforceCohesion(d)).toEqual(enforceCohesion(enforceCohesion(d)));
  });
});

describe("uniqueness", () => {
  const base = createDefaultDraft("perfume-beauty", "en").design;
  it("an identical design scores low, a very different one scores higher", () => {
    const same = computeUniqueness(base, [structuredClone(base)]);
    const other = computeUniqueness(surprise(base, 777, "all"), [base]);
    expect(same).toBeLessThan(other);
  });
  it("is 100 with nothing to compare against and always within 0..100", () => {
    expect(computeUniqueness(base, [])).toBe(100);
    const v = computeUniqueness(base, [base, surprise(base, 5, "all")]);
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThanOrEqual(100);
  });
  it("the combination count clears 50,000", () => {
    expect(totalCombinations()).toBeGreaterThan(50_000);
    expect(factors.every((f) => f.options >= 1)).toBe(true);
  });
});

const product = (id: string, price: number): Product => ({
  id,
  slug: id,
  title: id,
  description: "",
  price,
  compareAtPrice: null,
  stock: 9,
  sku: id,
  categoryId: "c",
  images: [],
  tags: [],
  rating: 5,
  reviewCount: 0,
  variants: [],
  status: "active",
  seoTitle: "",
  seoDescription: "",
});
const settings = { shippingFlatRate: 8, freeShippingOver: 100, taxRate: 10 };
const lines: CartLine[] = [
  { productId: "a", quantity: 2, selections: {} },
  { productId: "b", quantity: 1, selections: {} },
];
const products = [product("a", 30), product("b", 20)];
const coupon = (c: Partial<Discount> = {}): Discount => ({
  id: "d",
  code: "X",
  type: "percentage",
  value: 10,
  minimum: 0,
  expiresAt: null,
  usageLimit: 0,
  used: 0,
  active: true,
  ...c,
});

describe("cart and coupons", () => {
  it("totals subtotal, shipping and tax", () => {
    const t = calculateCart(lines, products, null, settings);
    expect(t.subtotal).toBe(80);
    expect(t.shipping).toBe(8);
    expect(t.tax).toBeCloseTo(8);
    expect(t.total).toBeCloseTo(96);
  });
  it("shipping is free over the threshold", () =>
    expect(
      calculateCart([{ productId: "a", quantity: 4, selections: {} }], products, null, settings)
        .shipping,
    ).toBe(0));
  it("applies a percentage coupon", () =>
    expect(calculateCart(lines, products, coupon(), settings).discount).toBeCloseTo(8));
  it("applies a fixed coupon but never beyond the subtotal", () => {
    expect(
      calculateCart(lines, products, coupon({ type: "fixed", value: 15 }), settings).discount,
    ).toBe(15);
    expect(
      calculateCart(lines, products, coupon({ type: "fixed", value: 999 }), settings).discount,
    ).toBe(80);
  });
  it("a free-shipping coupon removes shipping", () =>
    expect(
      calculateCart(lines, products, coupon({ type: "shipping", value: 0 }), settings).shipping,
    ).toBe(0));
  it("rejects expired, inactive, under-minimum and exhausted coupons", () => {
    for (const c of [
      coupon({ expiresAt: Date.now() - 1000 }),
      coupon({ active: false }),
      coupon({ minimum: 500 }),
      coupon({ usageLimit: 3, used: 3 }),
    ])
      expect(calculateCart(lines, products, c, settings).discount).toBe(0);
  });
  it("a usage limit of 0 means unlimited", () =>
    expect(
      calculateCart(lines, products, coupon({ usageLimit: 0, used: 50 }), settings).discount,
    ).toBeGreaterThan(0));
  it("an empty cart costs nothing", () =>
    expect(calculateCart([], products, null, settings).total).toBe(0));
});

describe("domain validator", () => {
  it("accepts real domains and normalises them", () => {
    expect(validateDomain("RoseParfum.com").valid).toBe(true);
    expect(validateDomain("https://shop.example.co.uk/").domain).toBe("shop.example.co.uk");
  });
  it("rejects empty, ip, bare words and platform subdomains", () => {
    for (const v of [
      "",
      "192.168.0.1",
      "localhost",
      "my store.com",
      "-bad.com",
      "foo.myshopify.com",
      "x.vercel.app",
    ])
      expect(validateDomain(v).valid).toBe(false);
  });
  it("warns about .tn ownership but still accepts it", () => {
    const r = validateDomain("boutique.tn");
    expect(r.valid).toBe(true);
    expect(r.message).toMatch(/Tunisian/);
  });
  it("exposes the DNS records to configure", () =>
    expect(dnsRecords.map((r) => `${r.type} ${r.host}`)).toEqual(["A @", "A www"]));
  it("treats www as the same domain", () =>
    expect(validateDomain("https://www.shop.com/").domain).toBe("shop.com"));
});

describe("persistence migration", () => {
  it("falls back to an empty state for junk", () => {
    for (const junk of [null, undefined, 5, "x"])
      expect(migrateStudioState(junk)).toMatchObject({
        stores: [],
        carts: {},
        wishlists: {},
        adminSessions: {},
      });
  });
  it("fills missing keys without dropping stores", () => {
    const s = migrateStudioState({ stores: [{ id: "a" }] });
    expect(s.stores).toHaveLength(1);
    expect(s.carts).toEqual({});
    expect(s.adminSessions).toEqual({});
  });
  it("repairs a non-array stores value", () =>
    expect(migrateStudioState({ stores: "nope" }).stores).toEqual([]));
});

describe("store generation, auth and export", () => {
  it("clamps long slogans on a word boundary", () => {
    const s = clampSlogan(
      "Rare botanicals and resonant woods, composed in small batches with a unmistakable signature",
    );
    expect(s.length).toBeLessThanOrEqual(80);
    expect(s.endsWith("a")).toBe(true);
  });
  it("buildStore is deterministic for a given draft", () => {
    const d = createDefaultDraft("fashion", "fr");
    const a = buildStore(d, "s1", "", "live");
    const b = buildStore(d, "s1", "", "live");
    expect(a.catalog.products.map((p) => p.id)).toEqual(b.catalog.products.map((p) => p.id));
    expect(a.orders.length).toBe(b.orders.length);
  });
  it("hashes passwords with a salt and verifies them", async () => {
    const h = await hashPassword("S3cret!pass");
    expect(h).not.toContain("S3cret");
    expect(await verifyPassword("S3cret!pass", h)).toBe(true);
    expect(await verifyPassword("wrong", h)).toBe(false);
    expect(await hashPassword("S3cret!pass")).not.toBe(h);
  });
  it("rates password strength and generates strong ones", () => {
    expect(passwordStrength("abc")).toBe(0);
    expect(passwordStrength(generatePassword())).toBeGreaterThanOrEqual(3);
  });
  it("the exported config never contains the plain password", () => {
    const store = buildStore({ ...createDefaultDraft("general", "en") }, "s2", "salt:hash", "live");
    store.admin.initialPasswordPlain = "plain-secret";
    expect(JSON.stringify(exportConfig(store))).not.toContain("plain-secret");
  });
  it("the zip contains deploy files and no credentials by default", async () => {
    const store = buildStore(createDefaultDraft("general", "en"), "s3", "x", "live");
    const r = await buildZip(store, { includeCredentials: false, includeAdmin: true });
    expect(r.files).toEqual(
      expect.arrayContaining([
        "store.config.json",
        "CNAME",
        "_redirects",
        "vercel.json",
        "DNS-SETUP.md",
        "README.md",
      ]),
    );
    expect(r.files).not.toContain("ADMIN-CREDENTIALS.txt");
  });
});
