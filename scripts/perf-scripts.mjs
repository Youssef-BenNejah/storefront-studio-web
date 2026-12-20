// lists the scripts a storefront home load downloads (name, transferred KB). node scripts/perf-scripts.mjs <storeId>
import { chromium } from "@playwright/test";
const id = process.argv[2]; const b = await chromium.launch({ channel: "chrome" }); const p = await b.newPage();
const cdp = await p.context().newCDPSession(p); await cdp.send("Network.enable"); const m = new Map(); const rows = [];
cdp.on("Network.requestWillBeSent", (e) => m.set(e.requestId, { url: e.request.url, type: e.type }));
cdp.on("Network.loadingFinished", (e) => { const t = m.get(e.requestId); if (t?.type === "Script") rows.push([t.url.split("/").pop(), Math.round(e.encodedDataLength / 1024)]); });
await p.goto(`http://localhost:8082/site/${id}`); await p.locator("article").first().waitFor(); await p.waitForTimeout(2500);
rows.sort((a, b) => b[1] - a[1]); console.log(JSON.stringify(rows)); console.log("total", rows.reduce((s, r) => s + r[1], 0)); await b.close();
