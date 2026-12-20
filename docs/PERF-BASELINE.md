# Phase B1: performance baseline

Measured 2026-12-20 on the dev machine (12 logical cores, Windows, Docker Desktop). Backend jar on the host, Mongo and Redis in Docker, k6 in Docker, Chrome 1 worker. **These numbers are relative, for before/after comparison. They are not production capacity.** Frontend numbers are from the production build, served by `docs/perf/serve-build.mjs` (gzip on, immutable cache on assets). Raw results are in `docs/perf/`.

Nothing in the backend or its rate limits was changed for these runs. Each virtual user sends its own `X-Forwarded-For`, which the app trusts, so the per-IP limits behave as with real shoppers.

## Test data

`backend/perf/seed-catalogs.js` clones the demo store "ridge-outdoor" into three stores (5 categories, 20% of products on sale, images, variants as in the demo data).

| Store | Products in Mongo | Products the API serves |
|---|---|---|
| perf-100 | 100 | 100 |
| perf-5k | 5,000 | **2,000** |
| perf-50k | 50,000 | **2,000** |

The storefront service loads at most 2,000 products per request (`StorefrontService.MAX_PRODUCTS`), so bigger catalogues are silently truncated. See finding 4.

## Frontend: first load of `/site/:id` (median of 3, desktop Chrome, no throttling)

| Store | First product card | Requests | Transfer | JS | Catalogue requests | Catalogue bytes | JS heap |
|---|---|---|---|---|---|---|---|
| perf-100 | 0.38 s | 74 | 703 KB | 262 KB | 4 | 175 KB | 6 MB |
| perf-5k | 3.4 s | 138 | 4,050 KB | 262 KB | 68 | 3,513 KB | 12 MB |
| perf-50k | 3.4 s | 138 | 4,050 KB | 262 KB | 68 | 3,513 KB | 12 MB |

The 5k and 50k rows are identical because of the 2,000 cap. Once the cap is lifted, the 50k figure will be much worse. Today the first screen waits for the whole catalogue (`fetchPublicStore` pages through every product, 60 at a time).

Raw: `frontend-baseline-100-5k.json`, `frontend-baseline-50k.json`.

## Frontend: Lighthouse (mobile, simulated slow 4G, perf-100, median of 3)

| Page | Score | FCP | LCP | CLS | TBT | JS transfer | Total transfer | Requests |
|---|---|---|---|---|---|---|---|---|
| Home | 47 | 1.74 s | **10.2 s** | 0.026 | 745 ms | 262 KB | 714 KB | 75 |
| Collection | 52 | 1.73 s | **10.7 s** | 0 | 525 ms | 262 KB | 664 KB | 70 |
| Product | 47 | 1.73 s | **10.1 s** | 0.001 | 732 ms | 262 KB | 790 KB | 80 |
| Cart (1 run) | 57 | 1.74 s | 9.7 s | 0.004 | 356 ms | 262 KB | 594 KB | 63 |
| Checkout | not measured (script timed out) | | | | | | | |

Raw: `lighthouse-perf-100.txt`. The LCP of about 10 s on every page means the main image or hero shows only after everything else: JS, then the catalogue, then render, then images that are not sized or prioritised. FCP is fine (1.7 s). The score is limited by LCP and TBT.

## Frontend: what a storefront home load downloads (gzip transfer, 255 KB of JS)

index 87 KB, Storefront 29, chrome 24, schemas 23, link 22, defaults 20, useMutation 12, ctx 11, demo 6, rest under 5 KB each (`home-scripts.txt`). The storefront entry pulls in `schemas` (zod, 23 KB), `defaults` and `demo` (wizard and seed data), and `chrome`, plus 20 small route chunks for admin and platform pages (`admin`, `stores`, `platformExtras`, `BrowserFrame`). None of these are needed to show a shop. The bundle visualiser was not installed (not approved), so the breakdown inside `index` is still to do.

## Backend: k6, ramp 0 to 200 virtual users over 3.5 minutes

| Script | Store | RPS | p50 | p90 | p95 | max | Error rate | Notes |
|---|---|---|---|---|---|---|---|---|
| browse (config, categories, home, collection, product, search) | perf-100 | 402 | 132 ms | 394 ms | 510 ms | 1.9 s | 0.01% | 11 failed requests in 76,902 |
| browse | perf-5k | **48** | **2.5 s** | 5.3 s | 6.2 s | 12 s | 0% | Mongo at 210 to 270% CPU |
| browse | perf-50k | **42** | **2.7 s** | 6.5 s | 7.7 s | 17 s | 0% | Mongo at 640 to 710% CPU |
| mixed (90% browse, 8% cart, 2% order) | perf-100 | 392 | 61 ms | 220 ms | 290 ms | 1.6 s | 0% | |
| cart and checkout | perf-100 | 276 | 10 ms | 17 ms | 27 ms | 0.7 s | see note | |
| admin (login once, orders, products, analytics, stats) | ridge-outdoor | 333 | 12 ms | 31 ms | 42 ms | 0.16 s | 0.02% | |

Cart and checkout note: k6 counts a 422 as failed. 46.8% of requests were 422 "out of stock", because the 60 products on the first page ran out of stock after a few thousand orders. The script treats 200, 201 and 422 as correct, and all of those checks passed, so there were no 5xx errors and no 429s. This also shows stock is respected under load. The oversell test proper is in B7.

At 100 products the backend is healthy: 400 RPS with p95 under 0.5 s on a laptop. At 5,000 and 50,000 products it falls over, about 8 times lower throughput and about 20 times higher latency.

Raw: `k6-*.json` (summaries), `k6-*.txt` (console), `stats-*.txt` (Mongo CPU and memory every 10 s). JVM heap and GC were not sampled (no actuator access); to add in B2.

## Mongo profiler (slow ops over 20 ms during the runs, 622 total)

`slow-queries.txt`, `explain.txt`. Biggest items:

| Operation | Plan | Count | Avg | Docs examined (avg) | Problem |
|---|---|---|---|---|---|
| products, storefront catalogue (`storeId`, `deletedAt`, `status`, sorted by `_id`) | IXSCAN `_id` | 130 + 65 getmore | 66 ms | 5,124 per 97 returned | Walks the `_id` index across **all stores' products** and filters. Explain for the 50k store: 55,228 keys examined for 50,000 returned. No `(storeId, _id)` index |
| products by slug | IXSCAN (`storeId`, `slug`) | 134 | 28 ms | 96 | Index is right, the time is queueing under load |
| orders, count and list by store and status | IXSCAN | 127 | 29 ms | 263 | Fine |
| idempotency_keys insert and remove | | 27 + 11 | 246 ms and 409 ms | | Slow under write load, to investigate (no TTL index seen) |

There are no collection scans (COLLSCAN) on public queries. The cost is the amount of data loaded and filtered in Java.

## Top findings

1. **Every public product request loads the whole catalogue** (up to 2,000 documents) from Mongo and filters, sorts, pages and builds facets in Java (`StorefrontService.products`). Cost grows with catalogue size: that is the 8x throughput drop and 20x latency rise above. A 60-product page of a 2,000-product store reads 2,000 documents. Fix: query Mongo with indexes and projections, page in the database, compute facets with aggregation, and cache per store version (B2).
2. **The catalogue is silently capped at 2,000 products.** Stores with more show a truncated shop, and categories counts are wrong. Needs a decision and a fix in B2/B4.
3. **The storefront downloads the whole catalogue before the first product shows** (`fetchPublicStore`: 68 requests, 3.5 MB for 2,000 products, 3.4 s even on localhost). Fix: per-page loading (B4).
4. **LCP is about 10 s on slow 4G** on every page. Images are not sized, preloaded or responsive, and the page waits for JS and data (B3, B4).
5. **The storefront bundle ships admin and wizard code**: 255 KB gzip JS on the home page including zod schemas, wizard defaults and demo data, and about 20 admin and platform chunks (B5). Target is under 150 KB.

Smaller: the `products` query has no `(storeId, _id)` or `(storeId, status, deletedAt, categoryId)` index, idempotency key writes are slow under load, and the cart is in memory only, so a reload empties it.

## Proposed targets (from the enhancement plan, to agree)

| Metric | Baseline | Target |
|---|---|---|
| Lighthouse mobile performance (home, product) | 47 | 90+ |
| LCP (slow 4G) | 10.2 s | under 2.5 s |
| TBT | 745 ms | under 200 ms |
| First-load JS, home, gzip | 262 KB | under 150 KB |
| First render, 100 vs 50,000 products | 0.4 s vs 3.4 s (capped) | within 20% |
| Browse API p95 at 200 users, 100 vs 50k products | 0.5 s vs 7.7 s | under 300 ms, same at both sizes |
| Browse throughput at 50k products | 42 RPS | above 400 RPS |
| Errors under load | 0.01% | under 0.1%, no 5xx |

## Repeating the measurements

    node scripts/perf-frontend.mjs --stores perf-100,perf-5k,perf-50k
    node scripts/perf-lighthouse.mjs --store perf-100
    backend/perf/run-baseline.sh      (needs the k6 Docker image)

Stores come from `docker exec -i audit-mongo mongosh --quiet auditdb < backend/perf/seed-catalogs.js`.

## Limits of this baseline

Single machine: load generator, backend, Mongo and Redis share 12 cores, so absolute RPS is pessimistic for the backend and the real network is missing. Lighthouse ran on 100 products only; checkout was not captured; the bundle visualiser and JVM heap sampling are not done. Each load shape ran once (browse, mixed, cart and admin runs are minutes long); frontend and Lighthouse numbers are medians of 3.
