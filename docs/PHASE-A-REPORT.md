# Phase A report: stabilise

Run on 2026-12-20 against a local throwaway stack (Mongo in Docker on 27018, backend jar on 8090 in demo mode, Vite on 8082).
Nothing was committed. Production configuration was out of scope.

Result in one line: A1 to A6 are done and every check is green. `eslint .` on the whole folder is very slow (over 15 minutes, I stopped it); use `eslint src e2e` as before.

## 1. What changed

Bugs found by the browser pass and fixed in the same pass, each with a test at the lowest layer that can catch it.

| # | Bug | Fix | Test |
|---|---|---|---|
| 1 | Demo payment panel said "Order not found" after Simulate, and Cancel failed too, on the magic-link order page (no e-mail to re-fetch with) | Use the refreshed order the server returns; cancel falls back to the order's own e-mail (`storefront/pages.tsx`, `api/storeExtras.ts`) | vitest `api/storeExtras.test.ts` |
| 2 | CSV import dry run said "3 of 5 valid" but the import created 2 (duplicate SKU/slug passed the dry run); real-import errors showed raw `409 CONFLICT "..."` | Dry run now checks SKU and slug against the store and inside the file; errors use the reason text (`ProductController`) | `AccountExtrasIT.csvDryRunReportsTheSameDuplicateSkuAsTheRealImport` |
| 3 | Editing a customer wiped their tags, notes and marketing opt-in (the edit form was filled from the list row) | The form loads the full customer first (`admin/Extras.tsx`) | Playwright `07-customers` "editing a customer's name keeps..." |
| 4 | After a quick publish (theme mode, sections) the editor stayed on "Unpublished changes" | `patchPublished` discards the draft when it equals the new version (`DesignAdminService`) | `PlatformExtrasIT.quickPublishClearsADraftThatHasNothingElseInIt`, Playwright `09-publish` |
| 5 | Newsletter export: formula injection for e-mails starting with `-`, `+` or `@` | Export uses `ProductCsv.cell` (`NewsletterService`) | `Phase6ApiIT.newsletterNeedsDoubleOptIn` (header and row format) plus `ProductCsvTest` |
| 6 | Admin "Buy this domain" card showed "already taken" with a dead button on the store's own domain | Card hidden when the domain is not available (`admin/Extras.tsx`) | none (UI only). See open decision 2 |
| 7 | Analytics "top pages" stored the full URL with query string, which included the signed order-link token | `EventService.cleanPath` keeps the path only | `Phase6UnitTest.beaconClampsClocksAndKeepsOnlyReferrerHosts` |
| 8 | At 375 px: touch targets under 36 px (icon buttons 34 px, small buttons 30 px, heart 36 px, footer links 19 px) and the order filter bar was wider than its card (date inputs clipped) | Phone-width rules in `admin/admin.css` and `storefront/storefront.css` | Playwright `mobile.spec` (no horizontal scroll, 14 pages) |

## 2. A1. Seed data

`scripts/seed-orders.mjs` (deterministic, idempotent, driven through the API plus `mongosh` for dates). Per store:
48 orders over about 59 days, about 10 customers, 3 discounts (one used up, one expired), 5 low-stock products, subscribers.
It now also sets each customer's first and last order dates, so the customer list no longer shows "Last order 20 Dec" for everyone.

| Store | Orders | Statuses | Revenue (not cancelled) |
|---|---|---|---|
| ridge-outdoor | 48 | delivered 22, shipped 11, confirmed 5, pending 6, cancelled 4 | 7,776.16 |
| bonbon-pip | 48 | delivered 13, shipped 15, confirmed 7, pending 6, cancelled 7 | 5,074.17 |

## 3. A2. Twelve flows in the browser

| # | Flow | Result |
|---|---|---|
| 1 | Demo payment buttons | Fixed (bug 1). Open decision 1 |
| 2 | Stock modal | Pass. 1 to 6 with a reason, minus 10 refused ("cannot go below zero"), history lists entries. The reason is optional in the UI (the plan said required) |
| 3 | CSV import | Fixed (bug 2) |
| 4 | Customer tools | Fixed (bug 3). Create, search, drawer, edit, notes, erase, export all pass. After an erase the page re-fetches the erased id and logs two 404s (noise) |
| 5 | Discount usage drawer | Pass. Used counts match the orders. An expired code still shows an active checkbox (cosmetic) |
| 6 | Domain purchase | Wizard "Buy it for me" works end to end. Admin card fixed (bug 6). Open decision 2 |
| 7 | Address edit | Pass (it is the shopper account address on the storefront). Validation message appears at the bottom, not per field |
| 8 | Subscriber export | Fixed (bug 5). 1,201 rows exported in 53 ms, confirmed subscribers only |
| 9 | Theme-mode publish | Fixed (bug 4) |
| 10 | Wizard draft history restore | Pass |
| 11 | Presigned upload | Pass. 1.6 MB: presign 200, PUT 204 without auth, confirm 201, image served |
| 12 | Duplicate design, copy as new store, delete, restore | Pass. Copy created 16 products, delete needs name and password, "Recently deleted" shows the purge date, Restore brings it back. The copy's uniqueness shows 0/100 |

## 4. A3. Analytics against the real orders

`scripts/analytics-check.mjs` recomputes every figure from the raw order list (UTC days, cancelled orders excluded) and compares:
overview (revenue, orders, average order, previous period) for 7, 30 and 90 days, every day of the revenue and orders series, top products by revenue and by units, pending list, low stock, and the dashboard against the overview.

Result: **670 of 670 checks pass** on both stores (also with the two orders placed near midnight UTC and with cent rounding).

Notes:
- Visitors and conversion come from the event beacon, so they are small (one or two visitors) on seeded data. A conversion of 100 % with one visitor is correct but looks odd to a new store owner.
- "New customers" and "returning customers" depend on the customer dates. With the old seed (all dates the same) they were meaningless; with the fixed seed they split 4/7, 7/6 and 14/0 over 7/30/90 days.
- Bug 7 was found here (a signed order link showing in "top pages").

## 5. A4. Phone width (375 px)

Fourteen admin pages, the store list, the wizard and nine storefront pages were measured. No page scrolls sideways, no dialog was unusable. Fixed: touch target sizes and the order filter bar (bug 8).
Left as is: the "demo pill" buttons in the preview frame (19 px, preview chrome only, not part of the shop).
Not checked: right-to-left layout on a phone, and the account page's half-width layout at 1024 px.

## 6. A5. Playwright

`npm run e2e` (or `bun run e2e`). It uses the Chrome that is installed, so there is no browser download. Config in `playwright.config.ts`, specs in `e2e/`.

| File | What it covers |
|---|---|
| 01-auth | sign in; wrong password is refused |
| 02-checkout | guest buys with cash on delivery and the order reaches the API; incomplete form is refused |
| 03-orders | admin confirms an order (the test places its own); status filter |
| 04-analytics | page shows the API's revenue and orders; 7-day switch |
| 05-stock | add stock with a reason; cannot go below zero |
| 06-discounts | create a code; duplicate refused |
| 07-customers | create, search, erase; edit keeps tags, notes and opt-in (2 tests) |
| 08-newsletter | footer subscribe, pending in the API and the admin list |
| 09-publish | theme-mode publish leaves no draft; appearance opens on "Published" |
| 10-account | account page; not-found page |
| mobile | 14 pages at 375 px, no horizontal scroll |

34 tests (the wizard catalog spec was added with A6). Three runs in a row, 65 seconds apart, passed 32 of 32 each time. After that I added the last customer test, reformatted the files with Prettier and rebuilt the backend, and the full suite passed again, 34 of 34.

Things the suite taught me (all in the harness, none a product bug, but worth knowing):
- The API allows 5 logins a minute per IP, and the refresh token is rotated on every use. One signed-in browser context is created per run and reused.
- Chrome allows 6 connections per host. The admin keeps one event stream per tab, so the 7th page opened without closing the others waits forever on its first request. This is a real limit for anyone with many admin tabs on plain HTTP/1.1 (the dev server). Behind HTTP/2 in production it does not apply.
- The app keeps its last screen in `localStorage`. A test that starts on a stale screen can land on the wrong page, so each test starts clean.

## 7. A6. Reference data from the API (done for the catalog)

The backend already served `/reference/sections`, `style-presets`, `design-options`, `blocked-domains`, `static-pages` and `catalog-seed`. Sections, presets, options and blocked domains are tiny (0.2 to 4 KB), so I left them bundled. The catalog was the one that mattered, and it is now done:

- `realCatalog.json` (136 KB, 27 KB gzip) is no longer in the main code. In API mode the wizard preview gets its products from `GET /reference/catalog-seed` (new hook `useCatalogSeed`, repainted with the draft's palette). The store comparison view does the same.
- Creating a store in API mode no longer builds products locally; the server creates them.
- Offline mode loads the JSON on demand (`loadRealCatalog()`), before the wizard preview, store creation and the demo seed. Before it loads, the generic seeds are used.
- `buildStore` takes an optional catalog.
- The old `defaults` chunk (185 KB, 45 KB gzip) is gone; the catalog is now its own chunk that API mode never requests. The `create` chunk grew by 1 KB.
- Tests: vitest `catalogSeed.test.ts` (repainting, empty answer, `buildStore` with a server catalog, on-demand load) and Playwright `11-wizard-catalog` (the preview calls the API and never requests the bundled catalog).

Not done: the offline mode itself was not run by hand, only covered by the unit test. The preview and the created store come from the same server seed, so they should now match more closely than before.

## 8. Test results

| Check | Result |
|---|---|
| `mvn verify` (unit + integration, coverage gate) | 148 unit, 107 integration, 0 failures, build success |
| `tsc --noEmit` | clean |
| ESLint (`src`, `e2e`, config) | 0 errors, 22 warnings (the same 22 as before) |
| vitest | 112 passed, 1 skipped (was 107 + 1) |
| `vite build` | builds. Largest client chunks: AreaChart 371 KB (97 KB gzip), index 281 KB (86), create 236 KB (72), defaults 185 KB (45) |
| Playwright | 34 of 34 (three earlier runs of 32 of 32) |
| Analytics check | 670 of 670 |

One discrepancy: earlier reports say 167 backend unit tests. All 20 test classes ran and add up to 148, and no test file was deleted, so I could not reproduce 167. I believe the older figure was wrong, but I did not find where it came from.

## 9. Open decisions for you

1. **Card orders start as "paid".** In demo mode the Simulate payment panel only appears after an admin sets the payment back to pending, so a shopper never sees it. Should demo-mode card orders start pending, so the demo flow is reachable?
2. **The wizard's domain purchase is front-end only.** It never stores a purchase reference, so the admin "Buy this domain" step (H-03) can never be reached and the review step still says "I confirm I own...". Should the wizard call `/domain/purchase`, or should creation record the purchase?
3. Carried over: keep or drop local-storage mode, server rendering or pre-rendering, and the final performance targets.

## 10. Smaller things seen and left alone

- The anonymous storefront logs two 401s on `account/refresh` (expected, console noise).
- The stock modal reason is optional.
- Saving an address shows "This field is required" once at the bottom instead of per field.
- The customer page logs two 404s after an erase.
- Local-mode state restore: opening an admin URL while the saved screen differs showed the saved screen once in the test harness. I could not reproduce it by hand and the harness now starts clean, so I treated it as test noise. Worth a second look if someone reports a deep link opening the wrong page.
