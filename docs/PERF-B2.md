# Phase B2: backend quick wins, results

Measured 2026-12-20 on the same machine, data and k6 scripts as `PERF-BASELINE.md`. Raw results are in `docs/perf/` (`b2-*` after the first round of fixes, `b2final-*` after gzip). Relative numbers, not production capacity. Rate limits unchanged.

## Result (ramp to 200 virtual users, 3.5 min)

| Script | Store | Baseline RPS | B2 RPS | Baseline p95 | B2 p95 | Error rate |
|---|---|---|---|---|---|---|
| browse | 100 products | 402 | 691 | 510 ms | 33 ms | 0% |
| browse | 50,000 products | 42 | **732** | 7,747 ms | **45 ms** | 0.01% |
| mixed (90% browse, 8% cart, 2% order) | 100 products | 392 | 415 | 290 ms | 127 ms | 0.01% |
| mixed | 50,000 products | not measured | **483** | not measured | **32 ms** | 0.02% |
| cart and checkout | 100 products | 276 | 275 | 27 ms | 18 ms | 47% 422 "out of stock", as in the baseline (stock runs out) |
| admin | 5 pages of orders, products, analytics | 333 | 310 | 42 ms | 35 ms | 0.01% |
| browse, **uncached** (random page, sort, price window each time) | 50,000 products | 8 | **102** | 25.5 s | **0.96 s** | 0.02% |

Throughput at 50,000 products is now the same as at 100 (within 6%), and p95 is 45 ms against 33 ms. The 5,000-product run was not repeated (it sits between the two). The browse test is limited by its 1 s think time per user, so RPS is a ceiling of the test, not of the server. The admin and checkout numbers are unchanged within noise: this phase did not touch them.

## What changed

1. **The 2,000-product cap is gone and nothing loads the catalogue any more.** `StorefrontService` now filters, sorts and pages in Mongo with `skip`/`limit` and counts and facets by aggregation (list, search, related products, home, categories). Filters: category, price, tag, in stock, on sale, rating and variant options. A store with 50,000 products now reports 50,000.
2. **Five product indexes** (`MongoIndexInitializer`): `products_listing_id`, `_price_asc`, `_price_desc`, `_rating`, each led by `storeId, deletedAt, status, categoryId`. `explain()` (`docs/perf/explain-b2.txt`) shows an index merge-sort for every sort with 24 documents examined for 24 returned, and no blocking sort. Before, the catalogue query examined 55,228 index entries for 50,000 results. The order, customer and idempotency indexes the plan listed already existed (see the baseline's explain output).
3. **Server-side cache in Redis** (`PublicCache.cached`): each public GET is computed once per store version and URL, and served as stored JSON with its ETag (a repeat read costs two Redis lookups; a matching `If-None-Match` still gives 304). Facets and per-category counts are cached on their own (`memo`), so every page, sort and price window of one listing shares them. Identical concurrent misses wait for one computation instead of all running it (single flight), which is the stampede protection. If Redis is down, requests compute directly.
4. **Invalidation** (`StoreVersionFilter`): any successful write under `/api/v1/stores/{id}/...` (products, categories, settings, design, publish, media) and any shopper review bumps that store's version, so the next read recomputes. Entries also expire after 60 s. Covered by a new integration test (`publicReadsAreCachedAndRefreshAfterWrites`: price change visible at once, order visible in `/availability`, 304 on the same ETag).
5. **Gzip now works on public reads.** It was configured but never applied: Tomcat does not compress a response that carries a strong ETag. The ETag is now weak (`W/"…"`, `If-None-Match` handling unchanged). A home response went from 45,126 B to 3,746 B on the wire. Responses now also send `Vary: X-Store-Domain`, which a CDN needs for the `_` store key.
6. **Choices made:** orders do not bump the version, because one sale must not empty the cache of a busy store (the first version did, and the 50k mixed test fell to 49 RPS, p95 13.6 s). So listing stock can lag up to 60 s. Add-to-cart (`/availability`) is never cached, and checkout always checks live stock.

## Checks run

`mvn verify`: 148 unit and 108 integration tests (one new), 0 failures, coverage gate met. Playwright checkout, orders and stock specs pass against the new backend (6 of 6). Responses keep the same shape; the sorts keep their old tie-breaks.

## Not done, and why

- **`s-maxage` for versioned data:** not added. It needs the CDN decision from B6; the 60 s `max-age` plus `stale-while-revalidate` stays.
- **Tomcat threads and Mongo pool tuning:** not done. Virtual threads were already enabled. With 700 RPS from cache the server is not the limit on this machine, so tuning would be guesswork. Revisit in B7 with the stress matrix.
- **N+1 queries:** one left. `categories()` loads each category image asset by id (one query per category with an image). Small; fold into a batch query when images are reworked in B3.
- **Projections on list endpoints:** not done. The list needs most fields, and gzip plus the cache removed most of the cost. Reassess after B4 (the frontend then asks for pages, not everything).
- **JVM heap and GC sampling:** still missing; needs an actuator or JMX exposure that I did not want to switch on.
- **Deep pages are slow when uncached:** page 1,000 of 50,000 costs about 600 ms (`skip` reads past 24,000 index entries). The storefront will not paginate that deep, but a bot can. A page cap or keyset paging would fix it; I suggest a cap in B4.
- **Search is still a substring (regex) scan of the store's products:** correct and cached, but a cold search on 50,000 products costs about 1 s. A text index changes the matching rules, so it needs your decision (partial words would stop matching).
- **Uncached worst case is 102 RPS, p95 0.96 s,** above the 300 ms target. It only applies to listings nobody asked for in the last minute. If you want it lower, the next step is a smarter count (skip the count for filtered queries) and precomputed facets.

## Repeating

    docker exec -i audit-mongo mongosh --quiet auditdb < backend/perf/seed-catalogs.js
    backend/perf/run-b2.sh       (browse is run by hand: SHAPE=ramp STORE=perf-50k k6 run browse.js)
