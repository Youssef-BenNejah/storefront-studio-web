#!/usr/bin/env node
/**
 * B1.2: first page load of a storefront by catalogue size. Drives Chrome (Playwright) against the production build.
 *   node scripts/perf-frontend.mjs [--front http://localhost:8082] [--api http://localhost:8090] [--runs 3] [--stores perf-100,perf-5k]
 * Records per store: requests, transfer bytes, JS bytes, time to first product card, JS heap, catalogue requests.
 */
import { chromium } from "@playwright/test";
import fs from "node:fs";
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const FRONT = arg("front", "http://localhost:8082"), API = arg("api", "http://localhost:8090");
const RUNS = Number(arg("runs", 3)), SLUGS = arg("stores", "perf-100,perf-5k,perf-50k").split(",");
const OUT = arg("out", "docs/perf/frontend-baseline.json");
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

const adminToken = (await (await fetch(`${API}/api/v1/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "admin@demo.store", password: "Demo-Admin-2026" }) })).json()).data.accessToken;
const stores = (await (await fetch(`${API}/api/v1/stores?pageSize=100`, { headers: { authorization: `Bearer ${adminToken}` } })).json()).data.items;
const browser = await chromium.launch({ channel: "chrome" });
const results = {};
for (const slug of SLUGS) {
  const id = stores.find((s) => s.slug === slug).id;
  const runs = [];
  for (let r = 0; r < RUNS; r++) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Network.enable");
    let bytes = 0, js = 0, reqs = 0, catalogReqs = 0, catalogBytes = 0;
    const types = new Map();
    cdp.on("Network.requestWillBeSent", (e) => { reqs++; types.set(e.requestId, { url: e.request.url, type: e.type }); });
    cdp.on("Network.loadingFinished", (e) => {
      bytes += e.encodedDataLength; const t = types.get(e.requestId);
      if (t?.type === "Script") js += e.encodedDataLength;
      if (t && /\/public\/stores\/[^/]+\/products\?/.test(t.url)) { catalogReqs++; catalogBytes += e.encodedDataLength; }
    });
    const t0 = Date.now();
    await page.goto(`${FRONT}/site/${id}`, { waitUntil: "commit" });
    await page.locator("article").first().waitFor({ timeout: 600_000 });
    const firstProduct = Date.now() - t0;
    await page.waitForTimeout(3000); // the app keeps a connection open, so "network idle" never comes
    const loaded = Date.now() - t0;
    const heap = (await cdp.send("Runtime.getHeapUsage")).usedSize;
    runs.push({ firstProductMs: firstProduct, loadedMs: loaded, requests: reqs, transferKB: Math.round(bytes / 1024), jsKB: Math.round(js / 1024), catalogRequests: catalogReqs, catalogKB: Math.round(catalogBytes / 1024), heapMB: Math.round(heap / 1048576) });
    await ctx.close();
    console.log(slug, `run ${r + 1}`, JSON.stringify(runs.at(-1)));
  }
  const keys = Object.keys(runs[0]);
  results[slug] = { runs, median: Object.fromEntries(keys.map((k) => [k, median(runs.map((x) => x[k]))])) };
}
await browser.close();
fs.writeFileSync(OUT, JSON.stringify({ at: new Date().toISOString(), runs: RUNS, results }, null, 2));
console.log("wrote", OUT);

