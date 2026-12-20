#!/usr/bin/env node
/**
 * A1: seed realistic orders, customers, discounts, low-stock products and subscribers through the public/admin
 * API of a LOCAL throwaway backend (demo login only). Orders are placed through the admin "manual order" call so
 * checkout runs for real; only the dates are rewritten afterwards (the API cannot backdate) with one mongosh call
 * inside the `audit-mongo` container.
 *
 *   node scripts/seed-orders.mjs [--api http://localhost:8090] [--stores ridge-outdoor,bonbon-pip] [--orders 48]
 *
 * Idempotent: a store that already has orders is skipped, and its previous summary file is printed again.
 * Output: scripts/seed-summary.json (expected figures for A3) and a printed table.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const API = arg("api", "http://localhost:8090") + "/api/v1";
const SLUGS = arg("stores", "ridge-outdoor,bonbon-pip").split(",");
const ORDERS = Number(arg("orders", "48"));
const DB = arg("db", "auditdb");
const CONTAINER = arg("container", "audit-mongo");
const OUT = join(dirname(fileURLToPath(import.meta.url)), "seed-summary.json");

// deterministic PRNG so two runs on two fresh databases produce the same figures
let seed = 20261220;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const pick = (list) => list[Math.floor(rnd() * list.length)];
const money = (n) => Math.round(n * 100) / 100;

async function call(method, path, body, token, headers = {}) {
  const res = await fetch(API + path, {
    method,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* not json */
  }
  if (!res.ok)
    throw new Error(
      `${method} ${path} -> ${res.status} ${json?.code ?? ""} ${json?.detail ?? text.slice(0, 160)}`,
    );
  return json?.data ?? json;
}

const CUSTOMERS = [
  ["Amira Ben Salah", "amira@example.com", "+216 20 111 222"],
  ["Louis Martin", "louis@example.com", "+33 6 11 22 33 44"],
  ["Sofia Rossi", "sofia@example.com", "+39 333 123 4567"],
  ["Karim Haddad", "karim@example.com", "+213 550 12 34 56"],
  ["Emma Dubois", "emma@example.com", "+33 6 55 44 33 22"],
  ["Noah Becker", "noah@example.com", "+49 151 2345 6789"],
  ["Yasmine Trabelsi", "yasmine@example.com", "+216 98 765 432"],
  ["Lucas Moreau", "lucas@example.com", "+33 7 11 22 33 44"],
  ["Chloe Laurent", "chloe@example.com", "+33 6 99 88 77 66"],
  ["Omar Said", "omar@example.com", "+20 100 123 4567"],
];
// weights: the first three are repeat buyers
const WEIGHTS = [5, 4, 4, 2, 2, 1, 1, 1, 1, 1];
const pickCustomer = () => {
  let r = rnd() * WEIGHTS.reduce((a, b) => a + b, 0);
  for (let i = 0; i < WEIGHTS.length; i++) {
    r -= WEIGHTS[i];
    if (r < 0) return CUSTOMERS[i];
  }
  return CUSTOMERS[0];
};

/** Final status plan: roughly 40% delivered, 20% shipped, 15% confirmed, 15% pending, 10% cancelled. */
const pickFinal = () => {
  const r = rnd();
  if (r < 0.4) return "delivered";
  if (r < 0.6) return "shipped";
  if (r < 0.75) return "confirmed";
  if (r < 0.9) return "pending";
  return "cancelled";
};
const PATH = {
  pending: [],
  confirmed: ["confirmed"],
  shipped: ["confirmed", "shipped"],
  delivered: ["confirmed", "shipped", "delivered"],
  cancelled: ["cancelled"],
};

async function seedStore(token, slug) {
  const stores = await call("GET", "/stores", undefined, token);
  const store = stores.items.find((s) => s.slug === slug);
  if (!store) throw new Error(`store ${slug} not found`);
  const id = store.id;
  const existing = await call("GET", `/stores/${id}/orders?pageSize=1`, undefined, token);
  if (existing.total > 0) return { slug, id, skipped: true, orders: existing.total };

  const settings = (await call("GET", `/stores/${id}/settings`, undefined, token)).settings;
  const payments = settings.paymentMethods;
  const list = await call("GET", `/stores/${id}/products?pageSize=100`, undefined, token);
  const products = list.items.filter((p) => p.status === "active");

  // 1. discounts: one to be used, one expired, one with a limit of 2 uses
  const day = 86_400_000;
  const codes = {};
  for (const [code, body] of [
    ["WELCOME10", { type: "percentage", value: 10, minimum: 0, usageLimit: 0, active: true }],
    [
      "OLD5",
      {
        type: "fixed",
        value: 5,
        minimum: 0,
        usageLimit: 0,
        active: true,
        expiresAt: new Date(Date.now() + day).toISOString(),
      },
    ],
    ["LIMIT2", { type: "percentage", value: 20, minimum: 0, usageLimit: 2, active: true }],
  ]) {
    try {
      codes[code] = await call("POST", `/stores/${id}/discounts`, { code, ...body }, token);
    } catch (e) {
      if (!/exist|taken|already|DUPLICATE|CONFLICT/i.test(e.message))
        console.warn(`  discount ${code}: ${e.message}`);
    }
  }

  // 2. place the orders (stock first, so nothing sells out half way)
  for (const p of products)
    await call(
      "PATCH",
      `/stores/${id}/products/${p.id}/stock`,
      { set: 500, reason: "seed" },
      token,
    );
  const placed = [];
  for (let i = 0; i < ORDERS; i++) {
    const [name, email, phone] = pickCustomer();
    const nLines = 1 + Math.floor(rnd() * 3);
    const lines = [];
    const used = new Set();
    for (let k = 0; k < nLines; k++) {
      const p = pick(products);
      if (used.has(p.id)) continue;
      used.add(p.id);
      lines.push({ productId: p.id, quantity: 1 + Math.floor(rnd() * 3) });
    }
    const couponCode =
      i === 3 || i === 9 ? "WELCOME10" : i === 14 || i === 21 ? "LIMIT2" : undefined;
    const order = await call(
      "POST",
      `/stores/${id}/orders`,
      {
        name,
        email,
        phone,
        address: `${10 + i} Rue Principale`,
        city: pick(["Paris", "Lyon", "Tunis", "Sfax"]),
        postalCode: "7500" + (i % 9),
        country: pick(["France", "Tunisia"]),
        payment: pick(payments),
        delivery: rnd() < 0.85 ? "standard" : "pickup",
        couponCode,
        acceptTerms: true,
        marketingOptIn: rnd() < 0.4,
        lines,
      },
      token,
      { "Idempotency-Key": `seed-${slug}-${i}` },
    );
    const final = pickFinal();
    placed.push({
      index: i,
      orderId: order.orderId,
      number: order.number,
      final,
      total: Number(order.total),
      email,
    });
  }

  // 3. walk each order to its final status (+ mark card/paid ones)
  for (const o of placed) {
    for (const status of PATH[o.final]) {
      await call(
        "PATCH",
        `/stores/${id}/orders/${o.orderId}/status`,
        { status, note: "seed" },
        token,
      );
    }
  }

  // 4. backdate: order i of N goes to day (N-1-i)*60/N ago at a spread hour; two orders sit around midnight UTC
  const now = Date.now();
  const dates = placed.map((o, i) => {
    let t =
      now -
      Math.floor(((placed.length - 1 - i) * 59) / placed.length) * day -
      (3 + ((i * 37) % 17)) * 3_600_000;
    if (i === 10 || i === 11) {
      const d = new Date(now - 5 * day);
      d.setUTCHours(i === 10 ? 23 : 0, i === 10 ? 59 : 0, i === 10 ? 30 : 30, 0);
      if (i === 11) d.setUTCDate(d.getUTCDate() + 1);
      t = d.getTime();
    }
    return { orderId: o.orderId, at: new Date(t).toISOString() };
  });
  const js = `
    const d = ${JSON.stringify(dates)};
    let n = 0;
    for (const x of d) {
      const at = new Date(x.at);
      const r = db.orders.updateOne({ _id: ObjectId(x.orderId) }, { $set: { placedAt: at, createdAt: at } });
      n += r.modifiedCount;
    }
    // customers: the first order is when they joined, the last one is their last order
    db.orders.aggregate([
      { $match: { storeId: ${JSON.stringify(id)} } },
      { $group: { _id: "$customerId", first: { $min: "$placedAt" }, last: { $max: "$placedAt" } } },
    ]).forEach((g) => db.customers.updateOne({ _id: ObjectId(g._id) }, { $set: { createdAt: g.first, lastOrderAt: g.last } }));
    db.discounts.updateMany({ storeId: ${JSON.stringify(id)}, code: "OLD5" }, { $set: { expiresAt: new Date(Date.now() - 10 * 86400000) } });
    print("backdated " + n);`;
  try {
    const out = execFileSync(
      "docker",
      ["exec", CONTAINER, "mongosh", "--quiet", DB, "--eval", js],
      { encoding: "utf8" },
    );
    console.log("  " + out.trim());
  } catch (e) {
    console.warn("  backdating skipped (mongosh failed):", String(e.message).split("\n")[0]);
  }

  // 5. low stock: five products with 0 to 5 left, the rest keep what is left of 500
  const low = products.slice(0, 5);
  for (let i = 0; i < low.length; i++) {
    await call(
      "PATCH",
      `/stores/${id}/products/${low[i].id}/stock`,
      { set: i, reason: "seed low stock" },
      token,
    );
  }

  // 6. three newsletter subscribers (public endpoint; they stay "pending" until confirmed by email)
  for (const email of ["news1@example.com", "news2@example.com", "news3@example.com"]) {
    try {
      await new Promise((r) => setTimeout(r, 1500)); // the public endpoint is rate limited
      await call("POST", `/public/stores/${slug}/newsletter`, { email, source: "footer" });
    } catch (e) {
      console.warn(`  subscriber ${email}: ${e.message}`);
    }
  }

  return { slug, id, skipped: false, placed, dates, lowStockIds: low.map((p) => p.id) };
}

/** Expected figures from the API's own order list (what the Orders screen shows), for A3. */
async function summarize(token, slug, id) {
  const all = [];
  for (let page = 1; ; page++) {
    const r = await call("GET", `/stores/${id}/orders?pageSize=100&page=${page}`, undefined, token);
    all.push(...r.items);
    if (page >= r.totalPages) break;
  }
  const byStatus = {};
  let revenue = 0;
  const units = {};
  for (const o of all) {
    byStatus[o.status] = (byStatus[o.status] ?? 0) + 1;
    if (o.status !== "cancelled") {
      revenue = money(revenue + Number(o.total));
      for (const l of o.lines ?? []) units[l.title] = (units[l.title] ?? 0) + l.quantity;
    }
  }
  const top3 = Object.entries(units)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([title, qty]) => ({ title, qty }));
  const lowStock = (await call("GET", `/stores/${id}/analytics/low-stock`, undefined, token)) ?? [];
  const customers = new Set(all.map((o) => o.email)).size;
  return {
    slug,
    id,
    orderCount: all.length,
    byStatus,
    revenueExcludingCancelled: revenue,
    top3ByUnits: top3,
    lowStockCount: Array.isArray(lowStock) ? lowStock.length : (lowStock.items?.length ?? null),
    pending: byStatus.pending ?? 0,
    distinctCustomers: customers,
    oldest: all.at(-1)?.placedAt ?? all.at(-1)?.createdAt,
    newest: all[0]?.placedAt ?? all[0]?.createdAt,
  };
}

const login = await call("POST", "/auth/login", {
  email: "admin@demo.store",
  password: "Demo-Admin-2026",
});
const token = login.accessToken;
const results = [];
for (const slug of SLUGS) {
  console.log(`seeding ${slug} ...`);
  const r = await seedStore(token, slug);
  console.log(
    r.skipped ? `  already has ${r.orders} orders, skipped` : `  placed ${r.placed.length} orders`,
  );
  results.push(await summarize(token, slug, r.id));
}
const previous = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : null;
writeFileSync(
  OUT,
  JSON.stringify({ generatedAt: new Date().toISOString(), stores: results }, null, 2),
);
console.log(JSON.stringify(results, null, 2));
if (previous) console.log("(previous summary overwritten with the current database state)");
