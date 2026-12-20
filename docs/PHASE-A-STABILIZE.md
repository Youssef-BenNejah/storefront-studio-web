# Phase A: stabilize (verify, fix, de-duplicate, automate)

Self-contained. Read `ENHANCEMENT-PLAN.md` only if you need the wider context. Goal: find and fix real defects in what exists, remove duplicated data, and leave a Playwright safety net so Phase B refactors are safe. Production config is out of scope.

Estimated effort: 4 to 6 days.

## 0. Environment (every session)

```
docker run -d --name audit-mongo -p 27018:27017 mongo:7
bash $SP/runbackend.sh            # backend on 8090, DEMO_MODE=true, ALLOWED_ORIGINS=http://localhost:8082
cd frontend && VITE_API_BASE_URL=http://localhost:8090 node node_modules/vite/bin/vite.js dev --port 8082
```

- `SP` is the session scratchpad. `runbackend.sh` runs the built jar, so rebuild with `./mvnw package` first (stop the backend by PID before packaging, the jar is locked).
- Port 8081 belongs to another project. Do not touch it or the `store-redis` container.
- Demo login: `admin@demo.store` / `Demo-Admin-2026` (throwaway backend only). Never read or print `backend/.env`.
- On a fresh Mongo the demo data is seeded at startup; store ids change every time, read them from `GET /stores`.
- Cleanup at the end: stop the backend and Vite by PID, `docker rm -f audit-mongo`.

## A1. Seed realistic data

Why: Analytics, low stock, pending orders and customer tools cannot be checked on empty demo data.

Steps:
1. Write a seed script (`backend/scripts/seed-orders.*` or a Node script under `frontend/scripts/`) that talks to the public API, not to Mongo directly, so it also exercises checkout.
2. For two stores, create: 40 to 60 orders over the last 60 days (use the admin "manual order" endpoint L-03 so dates can be spread, or backdate in the script if the API allows), mixed statuses (pending, confirmed, shipped, delivered, cancelled), mixed payment methods, 8 to 12 customers with repeat buyers, 3 discount codes (one used, one expired, one limited), 5 products with stock 0 to 5 (to drive low-stock), 3 newsletter subscribers.
3. Keep the script idempotent (skip if orders already exist) and document its output (totals) so A3 can compare against it.
4. Record the expected figures: total revenue, order count per status, top 3 products by quantity, number of low-stock products, number of pending orders.

Done when: running the script twice gives the same totals and a printed summary exists.

## A2. Browser pass over the unverified flows

Use the built-in browser pane. For each flow: do it, check the network call and the result, check the console for errors, then fix defects found. Record each as pass, fixed, or open in the report.

| # | Flow | How to check |
|---|---|---|
| 1 | Demo payment buttons | Place a card order in demo mode; on the order page the panel appears (`/payments/intent` returns); click "paid" and "failed"; status and payment status update; outside demo mode the panel stays hidden |
| 2 | Stock modal | Products page: adjust stock up, down, set; reason is required; history list shows the entry; negative result is refused |
| 3 | CSV import dialog | Dry run with a file that has good and bad rows; errors list matches the rows; real import creates products; re-import does not duplicate (or does what the dialog says) |
| 4 | Customer tools | Create, edit, delete, note, export; search and paging |
| 5 | Discount usage drawer | Open a used code; usage rows match the orders from A1 |
| 6 | Domain purchase | Confirm flow in demo mode: price, confirm checkbox, success state, DNS records shown |
| 7 | Address edit | Order detail: edit shipping address; validation; saved value shown; audit entry |
| 8 | Subscriber export | Download works, file opens, columns correct, big list still works |
| 9 | Theme-mode publish | Appearance "Publish theme mode": storefront switches; the draft's ETag is refreshed (make an edit after, it must not give a 412) |
| 10 | Wizard draft-history restore | Edit the wizard three times, open the history button, restore the oldest, the page reloads with that draft |
| 11 | Presigned upload | Upload a file over 1 MB in Media; appears in the library |
| 12 | Duplicate design, copy as new store, restore deleted store | Already verified once; re-run after any change |

Rules: fix bugs in the same pass when they are small. For anything larger than half an hour, write it down in the report and decide with the user. Each fixed bug gets a regression test at the lowest layer possible.

## A3. Analytics against real orders

1. With A1 data loaded, open Analytics for each report (overview, sales, top products, low stock, pending orders, customers) and every range (7d, 30d, 90d).
2. Compare every figure with the A1 expected values and with a direct API call (`GET /stores/{id}/analytics/...`).
3. Check field names and shapes the UI reads against the real response (the UI was written against an empty-data shape). Add null and empty handling.
4. Check time zones: an order near midnight must land on the right day.
5. Check rounding: totals must equal the sum of orders to the cent.
6. Add an IT that places known orders and asserts the analytics totals, and a vitest for the mapper.

Done when: all figures match, and the tests above exist.

## A4. Mobile pass at 375 px

Use `resize_window` with the mobile preset (375 x 812). Reset to desktop at the end.

Admin screens to check: sign-in, My stores, create wizard (all steps), Overview, Orders (list, detail, new order modal), Products (list, edit, stock modal, CSV dialog), Customers, Discounts, Media, Appearance (editor and preview), Settings (all cards), Domain, Account.
Storefront screens to check: home, collection with filters, product, cart, checkout, order page, account, search overlay, wishlist.

Checklist per screen: no horizontal scroll, tap targets at least 40 px, text readable without zoom, dialogs fit and can scroll, tables become cards or scroll inside their own container, sticky bars do not cover content, RTL (Arabic) still lays out.

Output: a table of screen, problem, fix. Fix with CSS first; avoid new components.

## A5. Playwright suite (safety net for Phase B)

Setup:
- Add `@playwright/test` to the frontend dev dependencies, `playwright.config.ts` with `baseURL` http://localhost:8082, desktop and a 375 px mobile project, and a global setup that logs in and stores the state.
- Tests talk to the live local stack from section 0. They create their own data (unique names) and clean it.
- Scripts: `npm run e2e` (headless), `npm run e2e:ui`.

Critical flows to automate (each is one spec file):
1. sign-up or sign-in, sign-out
2. create a store through the wizard (fast path), see it in My stores
3. storefront: browse home, open a collection, open a product, add to cart, change quantity, checkout (cash on delivery), see the confirmation, open the order by magic link
4. admin: new product, edit stock, see it on the storefront
5. admin: manual order, change status, see it in analytics
6. CSV import (dry run then real)
7. duplicate store, delete, restore
8. appearance: change palette, publish, see it on the storefront
9. settings: wording override shows on the storefront (allow for the 60 s cache, or bust it with a query string)
10. mobile smoke: storefront add to cart and checkout at 375 px

Stability rules: no fixed sleeps, wait on network or visible state; one retry in CI only; trace on first retry.

Done when: all 10 pass three times in a row.

## A6. Move bundled local data to the API

Principle: static lists the backend can own become `GET /api/v1/reference/*` endpoints (public, cacheable, ETag), loaded with React Query (`staleTime` long). Fonts and palettes already work this way; copy that pattern (`frontend/src/api/reference.ts`, backend `reference` package).

| Data | Backend | Frontend change |
|---|---|---|
| Sections (ids, labels, variants) | `/reference/sections` | replace the bundled list; keep a tiny fallback for the offline mode only if local mode stays |
| Style presets | `/reference/style-presets` | `applyStylePreset` reads from the loaded list |
| Design options (layouts, button shapes, etc.) | `/reference/design-options` | panels build their choices from it |
| Blocked domains | `/reference/blocked-domains` (or a server-side check only, via the existing domain availability call, which is better: nothing to ship) | remove the list, rely on the API check in API mode |
| Static pages | already `/pages` | confirm the frontend uses it everywhere in API mode |
| Catalog seed (demo products) | belongs to store creation on the server (`productCount` already exists) | frontend stops shipping `realCatalog.json` in API mode; keep only for local mode if it stays |

Steps for each item: (1) add the endpoint with a backend test, (2) add the hook and type, (3) switch the consumer, (4) delete the bundled copy, (5) run tsc, vitest, the Playwright suite. Check bundle size before and after (`vite build` output), this also helps Phase B.

Done when: none of the lists above is imported statically in API mode, and the build is smaller.

## A7. Phase A report

Write `docs/PHASE-A-REPORT.md`: A1 totals, the A2 table (pass, fixed, open), A3 comparison, A4 table, A5 results, A6 bundle size delta, open issues, and test counts (`mvn test`, `mvn verify`, vitest, Playwright). Update `AUDIT-REPORT.md` section 4. Do not commit unless asked.

## Exit criteria

- All A2 flows pass or have a recorded open issue the user accepted.
- Analytics matches the seeded totals.
- No horizontal scroll or unusable dialog at 375 px.
- Playwright: 10 specs green, three runs in a row.
- Reference data comes from the API in API mode.
- `mvn test`, `mvn verify`, `tsc`, ESLint (0 errors), vitest, `vite build` all green.
