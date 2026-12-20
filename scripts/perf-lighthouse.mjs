#!/usr/bin/env node
/** B1.2: Lighthouse (mobile, simulated slow 4G) on the main storefront pages. node scripts/perf-lighthouse.mjs [--store perf-100] [--runs 3] [--out file] */
import { execFileSync } from "node:child_process"; import fs from "node:fs";
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const FRONT = arg("front", "http://localhost:8082"), API = arg("api", "http://localhost:8090"), SLUG = arg("store", "perf-100");
const RUNS = Number(arg("runs", 3)), OUT = arg("out", `docs/perf/lighthouse-${SLUG}.json`);
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const tok = (await (await fetch(`${API}/api/v1/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "admin@demo.store", password: "Demo-Admin-2026" }) })).json()).data.accessToken;
const id = (await (await fetch(`${API}/api/v1/stores?pageSize=100`, { headers: { authorization: `Bearer ${tok}` } })).json()).data.items.find((s) => s.slug === SLUG).id;
const first = (await (await fetch(`${API}/api/v1/public/stores/${id}/products?pageSize=1`)).json()).data.items[0].slug;
const pages = { home: "", collection: "/collections/all", product: `/products/${first}`, cart: "/cart", checkout: "/checkout" };
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const out = {};
const only = (process.env.PAGES || "").split(",").filter(Boolean);
for (const [name, path] of Object.entries(pages)) {
  if (only.length && !only.includes(name)) continue;
  const runs = [];
  for (let r = 0; r < RUNS; r++) {
    const file = `${process.env.TEMP}/lh-${name}-${r}.json`;
    try {
      execFileSync("node", ["node_modules/lighthouse/cli/index.js", `${FRONT}/site/${id}${path}`, "--preset=perf", "--form-factor=mobile", "--output=json", `--output-path=${file}`, `--chrome-path=${CHROME}`, "--chrome-flags=--headless=new --no-sandbox", "--quiet"], { stdio: "ignore", timeout: 240_000 });
    } catch (e) { console.log(name, "run failed", String(e.message).slice(0, 100)); continue; }
    const j = JSON.parse(fs.readFileSync(file, "utf8")); const a = j.audits;
    const jsBytes = (a["network-requests"].details.items || []).filter((i) => i.resourceType === "Script").reduce((s, i) => s + i.transferSize, 0);
    runs.push({ score: Math.round(j.categories.performance.score * 100), fcp: Math.round(a["first-contentful-paint"].numericValue), lcp: Math.round(a["largest-contentful-paint"].numericValue), cls: +a["cumulative-layout-shift"].numericValue.toFixed(3), tbt: Math.round(a["total-blocking-time"].numericValue), jsKB: Math.round(jsBytes / 1024), transferKB: Math.round(a["total-byte-weight"].numericValue / 1024), requests: a["network-requests"].details.items.length });
    console.log(name, r + 1, JSON.stringify(runs.at(-1)));
  }
  if (runs.length) out[name] = { runs, median: Object.fromEntries(Object.keys(runs[0]).map((k) => [k, med(runs.map((x) => x[k]))])) };
}
fs.writeFileSync(OUT, JSON.stringify({ at: new Date().toISOString(), store: SLUG, results: out }, null, 2)); console.log("wrote", OUT);
