import { describe, expect, it } from "vitest";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { calculateCart } from "@/lib/commerce/cart";
import type { CartLine, Discount, Product } from "@/types/store";

/**
 * One-off generator for the pricing parity fixtures shared with the backend
 * (backend/src/test/resources/parity/cart-cases.json, copied to src/test/fixtures/cart-cases.json).
 * The expected values come from the real `calculateCart`, so the Java PricingService is checked against the browser.
 * Run with GEN_CART_FIXTURES=<output file> to regenerate; otherwise this file does nothing.
 */
const out = process.env["GEN_CART_FIXTURES"];

type Case = {
  name: string;
  products: { id: string; price: number }[];
  lines: { productId: string; quantity: number }[];
  coupon: null | {
    type: "percentage" | "fixed" | "shipping";
    value: number;
    minimum: number;
    usageLimit: number;
    used: number;
    active: boolean;
    /** hours from now; negative = already expired; null = never */
    expiresInHours: number | null;
  };
  settings: { shippingFlatRate: number; freeShippingOver: number; taxRate: number };
  delivery: "standard" | "pickup";
};

const P = [
  { id: "p1", price: 20 },
  { id: "p2", price: 19.99 },
  { id: "p3", price: 5.5 },
  { id: "p4", price: 0 },
  { id: "p5", price: 1234.56 },
  { id: "p6", price: 0.99 },
];
const S = { shippingFlatRate: 8, freeShippingOver: 100, taxRate: 10 };
const pct = (value: number, o: object = {}) => ({
  type: "percentage" as const,
  value,
  minimum: 0,
  usageLimit: 0,
  used: 0,
  active: true,
  expiresInHours: null,
  ...o,
});
const fixed = (value: number, o: object = {}) => ({ ...pct(value, o), type: "fixed" as const });
const ship = (o: object = {}) => ({ ...pct(0, o), type: "shipping" as const });
const L = (...a: [string, number][]) => a.map(([productId, quantity]) => ({ productId, quantity }));

const cases: Case[] = [
  { name: "empty cart", products: P, lines: [], coupon: null, settings: S, delivery: "standard" },
  {
    name: "one item under threshold",
    products: P,
    lines: L(["p1", 1]),
    coupon: null,
    settings: S,
    delivery: "standard",
  },
  {
    name: "reference cart (80 + 8 shipping + 8 tax)",
    products: P,
    lines: L(["p1", 4]),
    coupon: null,
    settings: { ...S, freeShippingOver: 200 },
    delivery: "standard",
  },
  {
    name: "free shipping at the exact threshold",
    products: P,
    lines: L(["p1", 5]),
    coupon: null,
    settings: S,
    delivery: "standard",
  },
  {
    name: "just under free shipping",
    products: P,
    lines: L(["p2", 5]),
    coupon: null,
    settings: S,
    delivery: "standard",
  },
  {
    name: "percentage coupon 10%",
    products: P,
    lines: L(["p1", 4]),
    coupon: pct(10),
    settings: { ...S, freeShippingOver: 200 },
    delivery: "standard",
  },
  {
    name: "percentage coupon with odd cents",
    products: P,
    lines: L(["p2", 3], ["p3", 1]),
    coupon: pct(15),
    settings: { ...S, freeShippingOver: 500 },
    delivery: "standard",
  },
  {
    name: "percentage coupon 100%",
    products: P,
    lines: L(["p1", 2]),
    coupon: pct(100),
    settings: S,
    delivery: "standard",
  },
  {
    name: "fixed coupon",
    products: P,
    lines: L(["p1", 4]),
    coupon: fixed(15),
    settings: { ...S, freeShippingOver: 200 },
    delivery: "standard",
  },
  {
    name: "fixed coupon larger than the cart",
    products: P,
    lines: L(["p1", 4]),
    coupon: fixed(999),
    settings: S,
    delivery: "standard",
  },
  {
    name: "shipping coupon removes the fee",
    products: P,
    lines: L(["p1", 1]),
    coupon: ship(),
    settings: S,
    delivery: "standard",
  },
  {
    name: "coupon under the minimum is ignored",
    products: P,
    lines: L(["p1", 2]),
    coupon: pct(20, { minimum: 100 }),
    settings: S,
    delivery: "standard",
  },
  {
    name: "coupon exactly at the minimum applies",
    products: P,
    lines: L(["p1", 5]),
    coupon: pct(20, { minimum: 100 }),
    settings: S,
    delivery: "standard",
  },
  {
    name: "inactive coupon is ignored",
    products: P,
    lines: L(["p1", 4]),
    coupon: pct(20, { active: false }),
    settings: S,
    delivery: "standard",
  },
  {
    name: "expired coupon is ignored",
    products: P,
    lines: L(["p1", 4]),
    coupon: pct(20, { expiresInHours: -2 }),
    settings: S,
    delivery: "standard",
  },
  {
    name: "future expiry still applies",
    products: P,
    lines: L(["p1", 4]),
    coupon: pct(20, { expiresInHours: 48 }),
    settings: S,
    delivery: "standard",
  },
  {
    name: "usage limit reached is ignored",
    products: P,
    lines: L(["p1", 4]),
    coupon: pct(20, { usageLimit: 3, used: 3 }),
    settings: S,
    delivery: "standard",
  },
  {
    name: "usage limit not reached applies",
    products: P,
    lines: L(["p1", 4]),
    coupon: pct(20, { usageLimit: 3, used: 2 }),
    settings: S,
    delivery: "standard",
  },
  {
    name: "usage limit 0 means unlimited",
    products: P,
    lines: L(["p1", 4]),
    coupon: pct(20, { usageLimit: 0, used: 50 }),
    settings: S,
    delivery: "standard",
  },
  {
    name: "zero tax rate",
    products: P,
    lines: L(["p5", 1]),
    coupon: null,
    settings: { ...S, taxRate: 0 },
    delivery: "standard",
  },
  {
    name: "fractional tax rate",
    products: P,
    lines: L(["p3", 7]),
    coupon: null,
    settings: { ...S, taxRate: 19.6, freeShippingOver: 500 },
    delivery: "standard",
  },
  {
    name: "free product line",
    products: P,
    lines: L(["p4", 3]),
    coupon: null,
    settings: S,
    delivery: "standard",
  },
  {
    name: "large cart",
    products: P,
    lines: L(["p5", 3], ["p1", 10], ["p6", 7]),
    coupon: pct(5),
    settings: S,
    delivery: "standard",
  },
  {
    name: "free shipping threshold zero",
    products: P,
    lines: L(["p1", 1]),
    coupon: null,
    settings: { ...S, freeShippingOver: 0 },
    delivery: "standard",
  },
  {
    name: "shipping flat rate zero",
    products: P,
    lines: L(["p1", 1]),
    coupon: null,
    settings: { ...S, shippingFlatRate: 0 },
    delivery: "standard",
  },
  {
    name: "discount drops the cart under free shipping",
    products: P,
    lines: L(["p1", 5]),
    coupon: pct(50),
    settings: S,
    delivery: "standard",
  },
  {
    name: "pickup removes shipping",
    products: P,
    lines: L(["p1", 1]),
    coupon: null,
    settings: S,
    delivery: "pickup",
  },
  {
    name: "pickup with a coupon",
    products: P,
    lines: L(["p2", 2]),
    coupon: pct(10),
    settings: S,
    delivery: "pickup",
  },
  {
    name: "same product on two lines",
    products: P,
    lines: L(["p3", 2], ["p3", 3]),
    coupon: null,
    settings: S,
    delivery: "standard",
  },
];

function run(c: Case) {
  const now = Date.now();
  const products = c.products.map((p) => ({ id: p.id, price: p.price })) as unknown as Product[];
  const lines: CartLine[] = c.lines.map((l) => ({ ...l, selections: {} }));
  const coupon: Discount | null = c.coupon
    ? {
        id: "d1",
        code: "TEST",
        type: c.coupon.type,
        value: c.coupon.value,
        minimum: c.coupon.minimum,
        expiresAt:
          c.coupon.expiresInHours === null ? null : now + c.coupon.expiresInHours * 3_600_000,
        usageLimit: c.coupon.usageLimit,
        used: c.coupon.used,
        active: c.coupon.active,
      }
    : null;
  const t = calculateCart(lines, products, coupon, c.settings);
  const shipping = c.delivery === "pickup" ? 0 : t.shipping;
  return {
    subtotal: t.subtotal,
    discount: t.discount,
    shipping,
    tax: t.tax,
    total: Math.max(0, t.total - t.shipping + shipping),
    freeShippingRemaining: t.freeShippingRemaining,
  };
}

describe("cart parity fixtures", () => {
  it("the shared fixtures still match calculateCart (the Java PricingService is tested against the same file)", () => {
    const cases = JSON.parse(readFileSync("src/test/fixtures/cart-cases.json", "utf8")) as (Case & {
      expected: Record<string, number>;
    })[];
    expect(cases.length).toBeGreaterThanOrEqual(20);
    for (const c of cases) {
      const got = run(c);
      for (const key of Object.keys(c.expected))
        expect(got[key as keyof typeof got], `${c.name}: ${key}`).toBeCloseTo(c.expected[key]!, 6);
    }
  });

  it.skipIf(!out)("writes the fixtures", () => {
    const result = cases.map((c) => ({ ...c, expected: run(c) }));
    mkdirSync(out!.replace(/[/\\][^/\\]+$/, ""), { recursive: true });
    writeFileSync(out!, JSON.stringify(result, null, 2));
    expect(result.length).toBeGreaterThanOrEqual(20);
  });
});
