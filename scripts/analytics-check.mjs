#!/usr/bin/env node
/**
 * A3: recompute every analytics figure from the raw order list and compare with GET /stores/{id}/analytics/*.
 * Days are UTC (what the server documents). Cancelled orders do not count towards revenue or orders.
 *
 *   node scripts/analytics-check.mjs [--api http://localhost:8090] [--stores ridge-outdoor,bonbon-pip]
 */
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const API = arg("api", "http://localhost:8090") + "/api/v1";
const SLUGS = arg("stores", "ridge-outdoor,bonbon-pip").split(",");
const cents = (n) => Math.round(Number(n) * 100);
let failures = 0;
let checks = 0;
const check = (label, got, want) => {
  checks++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) {
    failures++;
    console.log(
      `  FAIL ${label}\n       got  ${JSON.stringify(got)}\n       want ${JSON.stringify(want)}`,
    );
  }
};

async function call(path, token) {
  const res = await fetch(
    API + path,
    token ? { headers: { authorization: `Bearer ${token}` } } : undefined,
  );
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${path} -> ${res.status} ${json?.detail ?? ""}`);
  return json.data ?? json;
}

const login = await fetch(API + "/auth/login", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ email: "admin@demo.store", password: "Demo-Admin-2026" }),
}).then((r) => r.json());
const token = login.data.accessToken;
const stores = (await call("/stores", token)).items;

for (const slug of SLUGS) {
  const store = stores.find((s) => s.slug === slug);
  const id = store.id;
  console.log(`\n== ${slug}`);
  const orders = [];
  for (let page = 1; ; page++) {
    const r = await call(`/stores/${id}/orders?pageSize=100&page=${page}`, token);
    orders.push(...r.items);
    if (page >= r.totalPages) break;
  }
  const placed = (o) => new Date(o.placedAt ?? o.createdAt);
  const live = orders.filter((o) => o.status !== "cancelled");
  const dayOf = (d) => d.toISOString().slice(0, 10);
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  for (const [range, days] of [
    ["7d", 7],
    ["30d", 30],
    ["90d", 90],
  ]) {
    const start = new Date(today.getTime() - (days - 1) * 86_400_000);
    const end = new Date(today.getTime() + 86_400_000);
    const prevStart = new Date(start.getTime() - days * 86_400_000);
    const inWin = (o, a, b) => placed(o) >= a && placed(o) < b;
    const cur = live.filter((o) => inWin(o, start, end));
    const prev = live.filter((o) => inWin(o, prevStart, start));
    const sum = (list) => list.reduce((a, o) => a + cents(o.total), 0);

    const ov = await call(`/stores/${id}/analytics/overview?range=${range}`, token);
    check(`${range} revenue`, cents(ov.kpis.revenue), sum(cur));
    check(`${range} orders`, ov.kpis.orders, cur.length);
    check(`${range} aov`, cents(ov.kpis.aov), cur.length ? Math.round(sum(cur) / cur.length) : 0);
    check(`${range} prev revenue`, cents(ov.prev.revenue), sum(prev));
    check(`${range} prev orders`, ov.prev.orders, prev.length);

    const rev = await call(`/stores/${id}/analytics/revenue-series?range=${range}`, token);
    check(`${range} series length`, rev.length, days);
    check(
      `${range} series revenue total = overview`,
      rev.reduce((a, p) => a + cents(p.revenue), 0),
      sum(cur),
    );
    check(
      `${range} series orders total = overview`,
      rev.reduce((a, p) => a + p.orders, 0),
      cur.length,
    );
    const perDay = {};
    for (const o of cur)
      perDay[dayOf(placed(o))] = (perDay[dayOf(placed(o))] ?? 0) + cents(o.total);
    for (const p of rev) check(`${range} day ${p.date}`, cents(p.revenue), perDay[p.date] ?? 0);
    const ord = await call(`/stores/${id}/analytics/orders-series?range=${range}`, token);
    check(
      `${range} orders-series total`,
      ord.reduce((a, p) => a + p.orders, 0),
      cur.length,
    );

    for (const by of ["revenue", "units"]) {
      const tp = await call(
        `/stores/${id}/analytics/top-products?range=${range}&by=${by}&limit=50`,
        token,
      );
      const agg = {};
      for (const o of cur) {
        for (const l of o.lines ?? []) {
          const a = (agg[l.productId] ??= { units: 0, revenue: 0 });
          a.units += l.quantity;
          a.revenue += cents(l.lineTotal ?? l.price * l.quantity);
        }
      }
      check(`${range} top-products(${by}) count`, tp.length, Object.keys(agg).length);
      for (const row of tp) {
        check(`${range} top ${row.title} units`, row.units, agg[row.productId]?.units);
        check(`${range} top ${row.title} revenue`, cents(row.revenue), agg[row.productId]?.revenue);
      }
      const sorted = tp.map((r) => (by === "units" ? r.units : cents(r.revenue)));
      check(
        `${range} top-products(${by}) sorted desc`,
        sorted,
        [...sorted].sort((a, b) => b - a),
      );
    }
  }

  const pending = orders.filter((o) => o.status === "pending");
  const pend = await call(`/stores/${id}/analytics/pending-orders?limit=100`, token);
  check("pending count", pend.length, pending.length);
  const products = (await call(`/stores/${id}/products?pageSize=100`, token)).items;
  const low = await call(`/stores/${id}/analytics/low-stock?threshold=5`, token);
  const lowWant = products
    .filter((p) => p.status === "active" && p.stock <= 5)
    .map((p) => p.id)
    .sort();
  check("low-stock ids", (Array.isArray(low) ? low : low.items).map((p) => p.id).sort(), lowWant);

  const cust = await call(`/stores/${id}/analytics/customers?range=90d`, token);
  console.log("  customers report shape:", JSON.stringify(cust).slice(0, 200));
  const dash = await call(`/stores/${id}/dashboard?range=30d`, token);
  const ov30 = await call(`/stores/${id}/analytics/overview?range=30d`, token);
  check("dashboard overview = overview", dash.overview.kpis, ov30.kpis);
}
console.log(
  `\n${checks - failures}/${checks} checks passed${failures ? `, ${failures} FAILED` : ""}`,
);
process.exit(failures ? 1 : 0);
