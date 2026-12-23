# Storefront Studio: performance report (Phase B, B1 to B3)

Date: 2026-12-20. Scope: what was measured, what was changed, what it achieved, what is still open. Detail per step: `PERF-BASELINE.md` (B1), `PERF-B2.md` (B2), `PERF-B3.md` (B3). Raw data: `docs/perf/`. Plan: `PHASE-B-PERFORMANCE.md`.

## 1. Summary

| Area | Status |
|---|---|
| Backend under load, large catalogues | **Fixed.** 50,000 products now perform like 100: 732 requests/s, p95 45 ms (was 42 requests/s, p95 7.7 s) |
| Catalogue size limit | **Fixed.** The silent 2,000-product cap is gone |
| Public response size | **Fixed.** Gzip now applies (45 KB to 3.7 KB for a home response) |
| Image pipeline | **Partly done.** Responsive sizes, dimensions, placeholders, priority loading are in; WebP waits on the Bunny decision |
| Storefront page speed (Lighthouse mobile) | **Not fixed.** Score still 46 to 49, LCP about 9 s. Needs B4, B5, B6 |
| Budgets in CI, stress matrix, field metrics | **Not started** (B7) |

Bottom line: the server side is now fast and independent of catalogue size. The page a shopper sees is still slow, for reasons that sit in the frontend (JavaScript size, loading the whole catalogue before rendering, no server rendering). That is where the remaining work is.

## 2. Method

- One laptop (12 logical cores, Windows 10). Backend jar, Mongo (Docker), Redis (Docker), k6 (Docker) and Chrome all share it, so absolute numbers are relative, not production capacity. Use them to compare before and after.
- Test data: stores of 100, 5,000 and 50,000 products cloned from a demo store (`backend/perf/seed-catalogs.js`), with categories, variants, images, 20% on sale.
- Load: k6, ramp from 0 to 200 virtual users over 3.5 minutes (`backend/perf/*.js`). Each user sends its own `X-Forwarded-For`, so the per-IP rate limits behaved normally. No rate limit or production setting was changed.
- Frontend: production build, Chrome via Playwright for first load; Lighthouse 13 (mobile, simulated slow 4G, `--preset=perf`), median of 3 runs.
- Same scripts and data before and after each change. One change measured at a time where practical.

## 3. Baseline (B1)

### 3.1 Backend, ramp to 200 users

| Test | Store | Requests/s | p50 | p95 | Errors |
|---|---|---|---|---|---|
| Browse | 100 products | 402 | 132 ms | 510 ms | 0.01% |
| Browse | 5,000 | 48 | 2.5 s | 6.2 s | 0% |
| Browse | 50,000 | 42 | 2.7 s | 7.7 s | 0% |
| Mixed (90% browse, 8% cart, 2% orders) | 100 | 392 | 61 ms | 290 ms | 0% |
| Cart and checkout | 100 | 276 | 10 ms | 27 ms | 47% "out of stock" (test products sold out; no 5xx or 429) |
| Admin (orders, products, analytics) | demo store | 333 | 12 ms | 42 ms | 0.02% |

At 5,000 and 50,000 products Mongo CPU reached 270% and 710%.

### 3.2 Frontend first load (desktop, no throttling)

| Store | First product card | Requests | Transfer | Catalogue bytes | JS heap |
|---|---|---|---|---|---|
| 100 products | 0.38 s | 74 | 703 KB | 175 KB | 6 MB |
| 5,000 and 50,000 | 3.4 s | 138 | 4,050 KB | 3,513 KB | 12 MB |

The 5,000 and 50,000 rows are identical because of the 2,000-product cap.

### 3.3 Lighthouse, mobile, slow 4G, 100 products

| Page | Score | FCP | LCP | TBT | CLS | JS | Transfer |
|---|---|---|---|---|---|---|---|
| Home | 47 | 1.7 s | 10.2 s | 745 ms | 0.026 | 262 KB | 714 KB |
| Collection | 52 | 1.7 s | 10.7 s | 525 ms | 0 | 262 KB | 664 KB |
| Product | 47 | 1.7 s | 10.1 s | 732 ms | 0.001 | 262 KB | 790 KB |
| Cart | 57 | 1.7 s | 9.7 s | 356 ms | 0.004 | 262 KB | 594 KB |

### 3.4 Findings that drove the work

1. Every public product request loaded up to 2,000 products from Mongo and filtered, sorted and paged them in Java.
2. Stores above 2,000 products were silently truncated.
3. The product query walked the `_id` index across all stores (55,228 index entries for a 50,000-product store) because no store-scoped index existed.
4. The storefront downloaded the whole catalogue (68 requests, 3.5 MB) before showing a product.
5. The storefront bundle shipped admin, wizard and demo-data code (255 KB gzip of JavaScript on the home page).

## 4. Backend quick wins (B2)

### 4.1 Changes

- Listing, search, related products, home and category counts now run in Mongo with `skip`/`limit` and aggregation. Filters (category, price, tag, stock, sale, rating, variant options) are database criteria.
- Four new product indexes, one per sort, led by `storeId, deletedAt, status, categoryId`. `explain()` shows an index merge-sort for every sort, 24 documents examined for 24 returned.
- Redis cache per store and URL, keyed by a per-store version number. Merchant writes and reviews bump the version; entries also expire after 60 s. Facets and per-category counts are cached separately so every page and sort of one listing shares them. Identical simultaneous misses wait for one computation. If Redis is down, requests compute directly.
- Gzip was configured but never applied (Tomcat skips responses with a strong ETag). The ETag is now weak. Responses send `Vary: X-Store-Domain`.
- Orders do not invalidate the cache (one sale must not empty a busy store's cache). Listing stock can lag up to 60 s. `/availability` is never cached and checkout always reads live stock.

### 4.2 Results (same test, same data)

| Test | Store | Requests/s: before, after | p95: before, after | Errors after |
|---|---|---|---|---|
| Browse | 100 | 402, 691 | 510 ms, 33 ms | 0% |
| Browse | 50,000 | 42, **732** | 7,747 ms, **45 ms** | 0.01% |
| Mixed | 100 | 392, 415 | 290 ms, 127 ms | 0.01% |
| Mixed | 50,000 | not run, 483 | not run, 32 ms | 0.02% |
| Browse, every request a new listing (worst case for the cache) | 50,000 | 8, **102** | 25.5 s, **0.96 s** | 0.02% |
| Cart and checkout | 100 | 276, 275 | 27 ms, 18 ms | same as baseline |
| Admin | demo | 333, 310 | 42 ms, 35 ms | 0.01% |

Notes:
- Throughput at 50,000 products is within 6% of 100 products.
- One intermediate version invalidated the cache on every order. The mixed test on 50,000 products then fell to 49 requests/s, p95 13.6 s. That is why orders no longer bump the version.
- The browse test has a 1 s pause per user, so its requests per second is a ceiling of the test, not of the server. The 5,000-product run was not repeated.

### 4.3 Quality checks

`mvn verify`: 148 unit and 108 integration tests, 0 failures, coverage gate met. A new integration test covers cache invalidation after a price change, live stock in `/availability`, and 304 on a repeated ETag. Playwright checkout, orders and stock specs pass against the new backend.

## 5. Images (B3)

### 5.1 Changes

- Five widths per upload (320, 640, 960, 1280, 1920), never enlarged. Dimensions, a blurred placeholder (about 1 KB) and the average colour are stored and returned.
- The original is kept but no longer served publicly. Files keep a one-year immutable cache header.
- The public product API returns `srcset`, size, placeholder and colour per image, with one asset query per response.
- Frontend: one shared `<Img>` with `srcset`/`sizes`, intrinsic size, async decoding, placeholder, lazy loading by default and high priority for the LCP image. Applied to cards, product page, search, quick view and every hero and editorial slot.
- A backfill endpoint rebuilds sizes for existing assets and can import remote product photos.

### 5.2 Results (Lighthouse, 100 products, median of 3)

| Page | LCP: before, after | Transfer: before, after | Requests | Score |
|---|---|---|---|---|
| Home | 10.2 s, 9.3 s | 714 KB, 475 KB | 75, 71 | 47, 46 |
| Product | 10.1 s, 9.1 s | 790 KB, 617 KB | 80, 80 | 47, 49 |

Page weight fell by a third. LCP barely moved. The home-page timeline shows why: the first API call starts at 6.2 s (the 262 KB of JavaScript must download and run first), then config and categories, then product pages 1 and 2 in sequence, and the first card renders at 8 to 9 s. The image is the last link of that chain, not the bottleneck.

### 5.3 Open point: WebP

Java cannot write WebP. Re-encoding transparent images to PNG made a 1000 px demo photo 623 KB instead of 16 KB. With Bunny (Optimizer converts and resizes by URL), the Java WebP encoder is not needed. Proposed: keep one clean original, build the `srcset` from Bunny width parameters, keep the Java sizes for local development. Not implemented yet, awaiting your go-ahead. The remote-image import stays off until then.

## 6. Targets: where we stand

| Metric | Baseline | Now | Target | Status |
|---|---|---|---|---|
| Browse p95, 200 users, 50,000 products | 7.7 s | 45 ms | under 300 ms | **Met** |
| Browse throughput at 50,000 products | 42 requests/s | 732 | above 400 | **Met** |
| 50,000 vs 100 products, backend | 18x slower | within 6% | within 20% | **Met** |
| Errors under load | 0.01% | 0.01 to 0.02% | under 0.1%, no 5xx | **Met** |
| Uncached listing p95 (worst case) | 25.5 s | 0.96 s | under 300 ms | Not met |
| Lighthouse mobile score (home, product) | 47 | 46 to 49 | 90+ | Not met (B4 to B6) |
| LCP, slow 4G | 10.2 s | 9.3 s | under 2.5 s | Not met (B4 to B6) |
| TBT | 745 ms | about 650 to 980 ms | under 200 ms | Not met (B5) |
| First-load JS, home, gzip | 262 KB | 262 KB | under 150 KB | Not met (B5) |
| First render at 100 vs 50,000 products | 0.4 s vs 3.4 s (capped) | unchanged | within 20% | Not met (B4) |

## 7. Not measured or known limits

- Absolute capacity: everything shares one laptop. Production sizing needs a run on separate machines (planned in B7).
- JVM heap and GC: not sampled.
- Lighthouse was run on 100 products only; the checkout page failed to run.
- The bundle visualiser was not installed, so the contents of the main chunk are inferred from the file list.
- Deep pages cost about 600 ms uncached (page 1,000 of 50,000), because `skip` reads past all earlier entries. A page cap is proposed for B4.
- Search is a substring scan: about 1 s cold on 50,000 products. A text index would change matching (no partial words).
- Cart and checkout, and admin, were not changed by Phase B so far; their numbers are healthy at 100 products. The oversell, idempotency and rate-limit stress tests are planned in B7.
- Stock shown in listings can lag up to 60 s after an order.

## 8. What remains in Phase B

| Step | What it fixes | Size |
|---|---|---|
| B4 per-page loading | The 6 to 9 s wait for data; first render independent of catalogue size; the 262 KB to 150 KB path starts here | about 1 week |
| B5 split storefront from admin and wizard | JavaScript size (262 KB to under 150 KB), TBT, fonts | 2 to 4 days |
| B6 server-side render or pre-render | LCP under 2.5 s, SEO, hero image in the first response | 1 to 2 weeks |
| B3 finish (Bunny URLs) | Image weight on real photos, after your go-ahead | 1 day |
| B7 budgets, stress matrix, field metrics | CI fails when budgets are exceeded; 1,500-user, spike, soak, oversell, idempotency and rate-limit tests; final report | 3 to 5 days |

Decisions still needed from you: Bunny mode for images, SSR with edge cache or pre-render on publish (together with hosting), keep or drop local-storage mode, and the earlier open questions in `PHASE-A-REPORT.md`.
