# Storefront Studio: enhancement master plan

Date: 2026-12-19. Status: the spec (`BACKEND-API.md`) is fully implemented and consumed. This plan covers everything after that: making the product solid, then fast. Production configuration (`.env`, payments, object storage, CDN account, deployment) is **out of scope for now** and will be discussed later. Where a task needs infrastructure, this plan builds for it and leaves the setup out.

This file is the master. Read it once for the whole picture. For day-to-day work use the two phase files, which are self-contained and cheaper to load:

- `PHASE-A-STABILIZE.md`: verify, fix, move local data to the API, add automated browser tests.
- `PHASE-B-PERFORMANCE.md`: measure, then make every generated site fast, then stress test it.

---

## 1. Where the project stands (facts, not hopes)

Backend: Spring Boot 3.5, Java 21, MongoDB, Redis. Frontend: TanStack Start, React 19, Vite 8.

| Check | Result at the end of the last turn |
|---|---|
| Backend `mvn test` | 167 pass |
| Backend `mvn verify` (Testcontainers) | 105 integration tests pass |
| Frontend `tsc --noEmit` | clean |
| Frontend ESLint | 0 errors, 22 warnings |
| Frontend `vitest` | 107 pass, 1 skipped |
| `vite build` | builds |
| Spec endpoints | all implemented and used by the UI (API mode) |

What this does **not** prove: that the screens work well on a phone, that every dialog works in a real browser, that Analytics is right with real order data, or that anything is fast. Nothing has been measured for performance.

## 2. Known weaknesses (the work list)

These come from the audit and from reading the code. Items marked "unmeasured" are suspected, not proven.

### 2.1 Correctness and coverage gaps
1. **Screens never clicked through in the browser:** demo payment buttons, stock modal, CSV import dialog, customer tools, discount usage drawer, domain purchase, address edit, subscriber export, theme-mode publish button, wizard draft-history restore.
2. **Analytics:** field names for top products, low stock and pending orders were written against the empty-demo API shape. Never checked with real orders.
3. **Mobile:** the new screens were checked at desktop width only. No 375 px pass on the admin or the storefront.
4. **No automated browser tests.** Backend has 105 ITs and the frontend has unit tests, but no test drives the real UI end to end.

### 2.2 Architecture debt
5. **Local data bundled in the frontend:** sections, static pages, style presets, design options, blocked domains, catalog seed.
6. **Two modes:** local-storage mode and API mode. Most screens have two implementations. Double the code and double the test surface.
7. **Storefront downloads the whole public catalogue at start** (`fetchPublicStore`). Load time and memory grow with catalogue size.

### 2.3 Performance (all unmeasured until Phase B step 1)
8. Each generated site is the full SPA (admin, wizard and storefront in one app) served from `/site/:id`. Shoppers download code they never use.
9. Sites render in the browser. No server-rendered or pre-rendered HTML, so first paint and SEO are weaker than they could be.
10. Image delivery: processed on upload, but responsive sizes, modern formats and cache headers are not verified.
11. Mongo indexes were never checked against the real query shapes.
12. Public endpoints already send ETag and `Cache-Control: public, max-age=60, stale-while-revalidate=300`. Redis exists. Neither has been load tested.

### 2.4 Out of scope for now
Real `.env` values, a real payment provider, object storage (S3 or similar), CDN account and DNS, Checkstyle warning cleanup, deployment. (Checkstyle is cheap and can be slotted in anywhere if wanted.)

## 3. Principles for all the work

1. **Measure before and after.** No performance claim without a number from the same script on the same data.
2. **Small steps behind flags.** The storefront must keep working during the refactor. Use the existing `live` flag, one page at a time.
3. **Every fix gets a test** at the lowest layer that can catch it (unit, IT, or Playwright for UI flows).
4. **Honest reporting.** Each phase ends with a report that lists what was verified, what was not, and the numbers.
5. **No commits or pushes** unless the user asks. `frontend/AGENTS.md` says never rewrite published history.
6. **Stop only what you started** (by PID or port). Do not touch the unrelated server on port 8081 or the `store-redis` container.
7. **Secrets:** never read or print `backend/.env`. The demo login (`admin@demo.store`) is for the local throwaway backend only.

## 4. Order of work and why

| Order | Work | Why here |
|---|---|---|
| A1 | Seed realistic data (stores with orders) | Needed by every later check |
| A2 | Browser pass of unverified flows, fix bugs | Cheapest way to find real defects before refactoring |
| A3 | Analytics check against real orders | Same |
| A4 | 375 px mobile pass | Same |
| A5 | Playwright suite for the critical flows | Safety net for the refactors in B |
| A6 | Local data to API (reference endpoints) | Removes duplication before the storefront refactor |
| B1 | Baseline: Lighthouse, bundle sizes, k6 | Numbers to beat |
| B2 | Backend quick wins: indexes, compression, Redis caching | Low risk, immediate gain |
| B3 | Images: sizes, formats, caching | Low risk, large gain on image-heavy pages |
| B4 | Per-page storefront loading | Biggest single win |
| B5 | Split the storefront bundle from admin and wizard | Second biggest |
| B6 | Server-render or pre-render storefront pages | Hardest, highest payoff |
| B7 | Budgets in CI, then full stress test, re-measure | Proves it and keeps it |
| Decision | Keep or drop local-storage mode | Decide after A6 and B4 (see 6) |

Rough effort: Phase A about 4 to 6 days. Phase B about 3 to 4 weeks, with B4 (about a week) and B6 (1 to 2 weeks) as the big items.

## 5. Targets (to be confirmed after the B1 baseline)

These are proposed starting targets, not promises. They are set after measuring.

- Storefront, mobile profile on a throttled connection: LCP under 2.5 s, CLS under 0.1, TBT under 200 ms, Lighthouse performance 90+.
- Storefront JavaScript on first load: under 150 KB gzipped (home page).
- Home, collection and product API reads: p95 under 150 ms at 200 concurrent users on the dev machine, error rate under 0.5 percent.
- Time to first product visible is independent of catalogue size (100 vs 5,000 vs 50,000 products within 20 percent of each other).
- Checkout write path: p95 under 500 ms at 50 concurrent orders per second without overselling stock.

Caveat: load tests run on this machine, so they show relative gains and weak spots, not the capacity of a production server.

## 6. Decisions the user must make

1. **Local-storage mode: keep or drop?** Dropping it removes about half the screens and the duplicated tests. Keeping it as an offline demo means reducing it to a mock API layer so there is one set of screens. Decide after A6 and B4.
2. **SSR vs pre-render vs CDN-only (B6).** SSR (TanStack Start) gives fresh pages but needs a Node runtime. Pre-render on publish gives static files that a CDN serves, but needs an invalidation step. The choice depends on hosting, which comes later. Phase B builds the code path for both and defers the deployment choice.
3. **Performance targets** in section 5, once the baseline exists.

## 7. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Per-page loading breaks cart, wishlist or checkout | High | Page by page behind the `live` flag; Playwright suite from A5 runs after every step |
| Splitting bundles breaks routes or the standalone export | Medium | Keep route tests; verify `standalone/main.tsx` still builds |
| SSR leaks per-user data through a shared cache | High | Only cache public, anonymous pages; never cache responses that depend on cookies or tokens |
| Cache invalidation misses a change, so shoppers see stale products | Medium | Invalidate on every publish, product, price and stock write; test it |
| Load test results differ from production | Medium | Report relative numbers; repeat on real infrastructure later |
| Stock oversell under load | High | Concurrent checkout test in B7; the order IT already has stock rules, extend it |

## 8. Definition of done

Phase A done when: every flow in 2.1 has been clicked and works (or is fixed), Analytics matches a hand-computed total for a seeded store, the admin and storefront are usable at 375 px, a Playwright suite covers the critical flows and runs green, and the local data lists come from the API.

Phase B done when: the baseline and the final numbers are in a report, the targets in section 5 are met or the gap is explained, budgets fail CI when exceeded, and the stress test (ramp, soak, spike, big catalogue) has been run and written up.

## 9. Reports to produce

- `docs/PHASE-A-REPORT.md` at the end of Phase A.
- `docs/PERF-BASELINE.md` after B1 and `docs/PERF-FINAL.md` after B7, with the same tables so they can be compared.
- Update `docs/AUDIT-REPORT.md` section 4 as items close.
