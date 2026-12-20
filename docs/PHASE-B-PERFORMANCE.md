# Phase B: performance (measure, speed up, stress test)

Self-contained. Goal: every generated storefront is fast, and the backend holds up under load, with numbers to prove it. Run Phase A first, at least A1 (seed data) and A5 (Playwright), so refactors have a safety net. Production configuration (hosting, CDN account, DNS) is out of scope; build for it, do not set it up.

Estimated effort: 3 to 4 weeks. Biggest items: B4 (about a week) and B6 (1 to 2 weeks).

## 0. Ground rules

- Measure before and after with the same script and data. Save raw results under `docs/perf/` (JSON or text) and summarize in `PERF-BASELINE.md` and `PERF-FINAL.md` using the same table layout.
- Run each measurement 3 times and report the median.
- Test machine results are relative, not production capacity. Say so in the reports.
- Same environment setup as Phase A section 0. Stop only what you started.
- One change at a time, re-measure after each, so gains are attributable.

## B1. Baseline (do this first, 1 to 2 days)

### B1.1 Test data
Create stores with 100, 5,000 and 50,000 products (a script that uses the product import endpoint in batches, or a direct Mongo seed for the largest size, documented). Include categories, variants, images, and 20 percent of products on sale. Keep a "typical" store (100 products) as the default.

### B1.2 Frontend lab metrics
- Lighthouse (CLI, `--preset=perf`, mobile emulation, simulated 4G slow) on: home, collection, product, cart, checkout. Record performance score, FCP, LCP, CLS, TBT, total JS, total transfer.
- Bundle analysis: `vite build` plus a visualizer (`rollup-plugin-visualizer`). Record the size of each chunk and what is in the storefront entry. List modules that should not be there (admin, wizard, editor).
- Count requests and bytes for the first page load of `/site/:id` (browser network panel). Record how many bytes are the catalogue download at 100, 5,000 and 50,000 products.
- Memory: heap size after load at 5,000 products.

### B1.3 Backend baseline with k6
Install k6 (or use the Docker image `grafana/k6`; Gatling is an alternative). Scripts under `backend/perf/`:

| Script | Flow | Notes |
|---|---|---|
| `browse.js` | config, home, categories, collection page, product page, search | read-only, anonymous, the common case |
| `cart-checkout.js` | add lines, price quote, place order with an idempotency key | write path; uses unique emails |
| `admin.js` | login, list orders, list products, analytics | authenticated, lower volume |
| `mixed.js` | 90 percent browse, 8 percent cart, 2 percent checkout | realistic mix |

Load shapes for each: smoke (1 user), ramp (0 to 200 users over 5 min), then record p50, p95, p99, requests per second, error rate. Watch Mongo and Redis CPU and memory (`docker stats`) and JVM heap and GC (actuator or `jcmd`).

Disable or raise the rate limits for the test run only, through test configuration, never by editing production defaults. Record what limit was changed.

### B1.4 Query review
Turn on Mongo profiling at level 1 with a low threshold (for example 20 ms) during the k6 runs. List slow queries and `explain()` the public ones (products by store and category, search, home sections, order list). Note collection scans.

Deliverable: `docs/PERF-BASELINE.md` with all tables, the slow-query list, and the top 5 findings. Agree targets with the user (proposed targets are in `ENHANCEMENT-PLAN.md` section 5).

## B2. Backend quick wins (1 to 2 days)

1. **Indexes** from the B1.4 list. Typical candidates: products on `(storeId, deletedAt, categoryId, createdAt)`, `(storeId, slug)` unique, text or search index for search, orders on `(storeId, status, createdAt)` and `(storeId, number)`, customers on `(storeId, email)`. Declare them in the document classes (`@CompoundIndex`) so they exist in every environment. Verify with `explain()` that each public query uses an index.
2. **Compression:** enable `server.compression` for JSON, and confirm static and image responses are not double compressed.
3. **Redis caching of hot public reads** (config, categories, home, product list first page, product detail). Key by store id plus a per-store version number. Bump the version on any write that changes public data (publish design, product create/update/delete, price, stock, category, settings). This gives instant invalidation without scanning keys. TTL as a safety net (5 minutes).
4. **HTTP caching:** keep ETag and `Cache-Control`. For versioned data add `s-maxage` so a CDN can cache. Check `Vary` headers (the `X-Store-Domain` header must be in `Vary` for the domain-keyed requests).
5. **Connection pools and threads:** check Mongo pool size, Tomcat max threads, and consider virtual threads (Java 21, `spring.threads.virtual.enabled=true`), then re-measure; keep it only if it helps.
6. **N+1 checks:** the product list must not query categories or images per product. Fix any found.
7. **Projection:** list endpoints must return only fields the page uses (no full descriptions, no admin fields).

Re-run `browse.js` and `mixed.js`; record gains.

## B3. Images (2 to 3 days)

1. Audit current output: formats, dimensions, bytes, cache headers on `/media/**`.
2. On upload generate several widths (for example 320, 640, 960, 1280, 1920) in WebP, and AVIF if the server library supports it. Keep the original out of public paths. Store dimensions so the layout can reserve space.
3. Serve with `Cache-Control: public, max-age=31536000, immutable`; ids are unguessable and files do not change in place, so this is safe.
4. Frontend: a shared `<Img>` component that builds `srcset` and `sizes`, sets `width` and `height` (no layout shift), `loading="lazy"` and `decoding="async"` everywhere except the LCP image, which gets `fetchpriority="high"` and a preload.
5. Placeholder: a tiny blurred or dominant-colour placeholder from the server avoids empty boxes.
6. Backfill: a one-off job that creates the new sizes for existing images.
7. Test: Lighthouse "properly size images" and "next-gen formats" pass; check total image bytes on a collection page before and after.

## B4. Per-page storefront loading (about a week, the biggest win)

Problem: `fetchPublicStore` downloads the entire public catalogue before the first render. Load time and memory grow with catalogue size.

Approach: replace it with per-page queries (React Query), behind the existing `live` flag, one page at a time. The offline mode keeps its local data path until the keep-or-drop decision is made.

| Page | Data source | Notes |
|---|---|---|
| Shell (header, footer, theme) | `/config`, `/categories` | the only calls needed before first paint; cache for the session |
| Home | `/home` (featured, new, best sellers) | already exists, includes only what the home sections need |
| Collection | `/products?category=&sort=&page=&filters` | server paging and filtering; infinite scroll or pages; keep scroll position on back |
| Product | `/products/{slug}`, `/related`, `/availability` | prefetch on link hover or focus |
| Search | `/search`, `/search/results` | debounced; already partly used |
| Cart | server cart (T-23) plus `/products/batch?ids=` for line display | no catalogue needed |
| Wishlist | server wishlist plus `/products/batch` | same |
| Recently viewed | `/products/recently-viewed` | same |
| Checkout | `/checkout/config`, `/shipping/quote`, price quote | no catalogue needed |
| Order page | `/orders/{n}` or the magic-link lookup | unchanged |

Steps:
1. List every place that reads `store.catalog.products` or `store.catalog.categories` (`grep` in `src/storefront` and `src/platform/SiteView.tsx`). Make a table of consumer, what it needs, which endpoint replaces it.
2. Add missing API capability only if needed: for example facet counts for filters, a "products by ids" endpoint (exists: `/products/batch`), sort options, a total count.
3. Introduce a `useCatalog*` hook layer in `src/api/storeExtras.ts` (or a new file) that returns the same shapes the components use today, so components change little.
4. Migrate in this order: shell, home, product, collection, search, cart, wishlist, recently viewed. After each, run the Playwright suite and the unit tests.
5. Remove the full-catalogue fetch from the API-mode path. Keep it only for local mode.
6. Add prefetching: product page data on hover, next collection page when the user is near the end.
7. Stale-while-revalidate: show cached data instantly, refresh in the background; honour the 60 s public cache headers.

Acceptance: first render does not depend on catalogue size (compare 100 vs 5,000 vs 50,000 products: within 20 percent); the network tab shows no request that returns all products; cart, wishlist and checkout tests pass.

Risks: stock shown stale on a cached page (use `/availability` on the product page and a fresh quote at checkout); filter state in the URL must survive reload; SEO depends on B6.

## B5. Split the storefront from admin and wizard (2 to 4 days)

Problem: shoppers download admin, wizard and editor code.

Steps:
1. From the B1 bundle analysis, find what the storefront entry pulls in (design editor panels, wizard, charts, admin tables, icon sets, zip export).
2. Route-level code splitting: the admin (`/site/:id/admin/*`), wizard (`/create`) and platform pages must be lazy chunks that the storefront route never imports. Use dynamic `import()` or the router's lazy routes.
3. Make the storefront route a separate entry that imports only `storefront/*`, the API client and the minimum UI. Check that shared modules (the `Store` type, design tokens) are tree-shakeable and do not drag in editors.
4. Fonts: load only the heading and body fonts the store's design uses, `font-display: swap`, preload the two used files, subset to the needed scripts (Latin, Arabic if `lang=ar`). Self-host, no third-party font CDN.
5. Icons: import individual icons, not the whole set.
6. Third-party code: audit dependencies in the storefront chunk; replace heavy ones (date libraries, large UI kits) with light ones or remove.
7. Budgets (enforced in B7): storefront first-load JS under 150 KB gzipped on the home page, per-route chunks under 60 KB.
8. Verify `standalone/main.tsx` (the exported store zip) still builds and works.

Acceptance: the storefront home page loads no admin or wizard module (check the network tab and the visualizer); JS budget met.

## B6. Server-rendered or pre-rendered pages (1 to 2 weeks)

Problem: pages render in the browser, so first paint waits for JavaScript and data, and crawlers see little.

The frontend is TanStack Start, which supports SSR. Two delivery options; build so both are possible and decide with the user when hosting is chosen.

**Option 1: SSR with edge caching.** The storefront routes render on the server using the same per-page queries from B4 (loader functions fetch the data, the HTML arrives filled, the client hydrates). Cache the HTML at a CDN or reverse proxy keyed by store and URL, with `s-maxage` and `stale-while-revalidate`.

**Option 2: pre-render on publish.** When a store is published or its catalogue changes, a job renders the key pages (home, collections, product pages) to static HTML and stores them; a CDN or the backend serves them. Needs an invalidation step on every relevant write (same version number as B2.3).

Common work for both:
1. Make storefront routes SSR-safe: no `window`, `document`, `localStorage` access during render; guard in effects. Move cart and wishlist reads to client-only components.
2. Loaders per route (home, collection, product) that fetch via the public API, with the shopper's domain or slug resolved on the server (`X-Store-Domain` for custom domains).
3. Head management: title, description, canonical URL, Open Graph and Twitter tags, JSON-LD (already exists for products), hreflang for language variants, the manifest link.
4. `robots.txt` and `sitemap.xml` per store (new public endpoints, generated from live products and categories, cached).
5. Streaming and critical CSS: inline the small critical CSS, defer the rest.
6. Safety: only anonymous, public pages are cacheable. Pages that depend on a session (account, cart contents, checkout) are rendered client-side or marked `private, no-store`. Test that a logged-in shopper's data never appears in a cached page.
7. Invalidation: publish design, product create, update and delete, price and stock changes, category changes, settings and wording changes all bump the store's content version; cached HTML is keyed by that version or purged.
8. Fallback: if SSR fails, serve the client-rendered shell (never a blank error page).

Acceptance: view-source of a product page contains the title, price and description; Lighthouse SEO 95+ and LCP improvement against the B1 baseline; a changed price shows on the cached page within the agreed time (test it); no cross-user leakage test passes.

Note: the real CDN, hosting and DNS are not set up here. Provide the cache headers, the invalidation hook and the documentation; the deployment is a later conversation.

## B7. Budgets, full stress test, final measurement (3 to 5 days)

### B7.1 Budgets in CI
- Lighthouse CI with assertions: performance 90+, LCP under 2.5 s, CLS under 0.1, TBT under 200 ms on home, collection and product (mobile profile).
- Bundle size check (for example `size-limit`): storefront first-load JS under 150 KB gzipped; fail the build when exceeded.
- k6 smoke test in CI against a seeded stack with thresholds (p95 under target, errors under 1 percent).
- Playwright suite from Phase A runs on every change.

### B7.2 Stress test matrix (backend, k6)

| Test | Shape | What it proves | Watch |
|---|---|---|---|
| Smoke | 1 user, 1 min | scripts and data are valid | errors |
| Load | steady 200 users, 15 min | normal peak behaviour | p95, p99, CPU, GC |
| Ramp (stress) | 0 to 1,500 users over 15 min | where it bends and where it breaks | error rate knee, latency knee |
| Spike | 50 to 1,000 users in 10 s, hold 2 min, drop | recovery and queueing | recovery time, thread and pool exhaustion |
| Soak | 100 users, 1 hour | leaks, slow growth | heap, connections, Redis memory, Mongo cache |
| Big catalogue | load test on 100, 5,000, 50,000 products | catalogue-size independence | list and search latency |
| Checkout contention | 50 concurrent orders for a product with stock 10 | no oversell, correct errors | stock, order count, duplicates |
| Idempotency | same idempotency key sent 20 times in parallel | exactly one order | order count |
| Rate limit | burst from one IP | limiter returns 429 with Retry-After, not 500 | status codes |
| Cache stampede | purge cache then 500 users hit home | no thundering herd on Mongo | Mongo CPU, request coalescing |

For each: the table of p50, p95, p99, RPS, error rate, max users with p95 under target, and a short note on the bottleneck found. Fix the top bottleneck, re-run, repeat at most twice.

### B7.3 Frontend field checks
- Lighthouse and WebPageTest on slow 4G mobile, with a 100-product and a 5,000-product store.
- A real-device check if one is available (a mid-range Android phone is the honest test).
- Core Web Vitals via the `web-vitals` library, sent to a small `POST /public/stores/{key}/vitals` endpoint (new, anonymous, rate limited, aggregated) so real shoppers' numbers can be seen later.

### B7.4 Final report
`docs/PERF-FINAL.md` with the same tables as the baseline plus a before and after column, targets met or not, remaining bottlenecks, and what a production environment must provide (CDN, cache layer, instance sizing guidance based on the measured RPS per CPU).

## Exit criteria

- Baseline and final reports exist with comparable tables.
- Home, collection and product pages meet the agreed Lighthouse and bundle budgets, or the gap is explained.
- Catalogue size no longer changes time to first product (within 20 percent from 100 to 50,000 products).
- The stress matrix has been run and written up; no oversell, no duplicate orders, no 500s under rate limiting.
- Budgets fail CI when exceeded.
- `mvn test`, `mvn verify`, `tsc`, ESLint (0 errors), vitest, Playwright, `vite build` all green.
- Nothing committed unless the user asked.

## Open decisions for the user

1. SSR with edge cache vs pre-render on publish (B6), decided together with hosting.
2. Keep or drop local-storage mode (affects B4, because local mode keeps the old full-catalogue path).
3. Final performance targets, after the B1 baseline.
