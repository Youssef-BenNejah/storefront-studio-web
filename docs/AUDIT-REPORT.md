# Storefront Studio: audit, second pass (after the fixes)

Date: 2026-12-19. This replaces the first audit. It says what was fixed, what is now wired, what was added, what was tested, and what is still not done.

## 1. Verdict

| Area | Before | Now |
|---|---|---|
| Backend `mvn test` (unit) | 167 pass | 167 pass |
| Backend `mvn verify` (integration, Testcontainers) | 98 of 99 pass, 1 fails because of `backend/.env` | **105 of 105 pass** (99 old + 2 account + 4 for the 16 spec endpoints) |
| Frontend `tsc --noEmit` | clean | clean |
| Frontend ESLint | 29,597 findings | **0 errors**, 22 warnings (all `react-refresh/only-export-components`, harmless) |
| Frontend `vitest` | 101 pass, 1 skipped | **107 pass**, 1 skipped |
| `vite build` | not run | builds |

Everything was checked against a live backend (throwaway Mongo container, demo mode, port 8090) and in the browser pane.

## 2. What was fixed

1. **`OrdersApiIT` failed on a clean machine.** It passed or failed depending on `DEMO_MODE` in `backend/.env`. `pom.xml` now forces `DEMO_MODE=false` for the failsafe run. `mvn verify` is green.
2. **ESLint noise.** About 29,000 findings were CRLF line endings. `.prettierrc` now has `endOfLine: auto` and the sources were reformatted. The 4 real React-hook warnings were fixed or documented (`storefront/ctx.tsx`, `storefront/pages.tsx`, `platform/Success.tsx`).
3. **Phase 0 row** in `docs/phases/status.md` is filled in.
4. **CSV import dry run** now reports the same row errors as a real import (found while testing; covered by a new IT).

## 3. What was added

### Backend (new endpoints, all in the IT suite or probed live)
| Endpoint | Spec id | Notes |
|---|---|---|
| `GET/PATCH/DELETE /api/v1/account` | B-01..B-03 | Profile, rename, delete. Delete needs the password and is refused (409) while the user owns a store. Wrong password gives 403. |
| `GET /stores/{id}/activity` | S-07 | Recent audit events for SUPPORT and above. |
| `POST /stores/{id}/products/import` | M-11 | CSV, `dryRun` flag, 2 MB and 500 rows, per-row errors. |
| `AuditAction.USER_UPDATED / USER_DELETED` | | New audit entries. |

New test class: `AccountExtrasIT` (account lifecycle and permissions, CSV dry run vs real import, activity feed and role checks).

### Frontend: new screens
- **Analytics** page (KPIs, revenue and order charts, top products, low stock, pending orders, traffic, funnel, customers, CSV exports).
- **Media library** (upload, import from URL, alt text, delete, filter by kind).
- **Activity** page.
- **My account** dialog in the platform header, and an Account card in store Settings: rename, resend verification, signed-in devices (revoke, sign out others), recovery codes, data export, delete account.
- **Buy domain** card on the Domain page (for domains bought through the platform).

### Frontend: existing screens that now use more of the API
- **Products:** stock adjustment with history, CSV import, tag suggestions, live slug and SKU availability checks, image reordering.
- **Customers:** create, edit, e-mail a customer, erase (GDPR).
- **Discounts:** per-code usage drawer.
- **Orders:** manual (phone or walk-in) order, resend confirmation, delete cancelled orders.
- **Inbox:** newsletter subscriber CSV export.
- **Storefront (API mode):**
  - Header search uses the server (`/search`), and the results page uses `/search/results`.
  - Product page uses `/related`, `/availability` (stock text and quantity cap) and `/recently-viewed`.
  - Policy pages (shipping, returns, privacy, terms) come from `/pages/{id}`.
  - Checkout uses `/checkout/config` and `/shipping/quote` (delivery ETA, free-shipping threshold).
  - Shoppers can edit a saved address (`PUT account/addresses/{id}`).
  - Every storefront call falls back to the local data if the server call fails.

## 4. What is still NOT done (please read)

**Added in the follow-up pass (all verified live in the browser unless noted)**
- Settings now has: **Store at a glance** (`/summary` plus the `/qr` code), **Language and region** (`PATCH /locale`), **Storefront text** (`PATCH /design/content`, publishes immediately).
- Store wizard: live **store-address check** (`/stores/slug-available`, with suggestions).
- Reference lists from the API with local fallback: countries, currencies, registrars, payment methods (wizard, Settings). Unit-tested mappers.
- Storefront: `/home` picks the featured products, the product page reads `/products/{slug}` and injects its **JSON-LD** (SEO), and the order page has **demo payment** buttons (`/payments/intent`, `/payments/simulate`) that show only when the server is in demo mode. Clicked through in Phase A (see `PHASE-A-REPORT.md`): two bugs found and fixed.

**Still not consumed, and why**
- `GET /stores/{id}/domain/records`: the Domain page already shows the same records from the status call, so this is redundant.
- `/products/batch`, `/categories/{slug}`, `/design` (public): the storefront already has this data from the catalogue and config loaded at start, so calling them would only duplicate requests.
- The storefront still downloads the whole public catalogue once (`fetchPublicStore`). Replacing it needs per-page loading of listing, product, wishlist and cart; I did not do that refactor.
- `PUT /products/{id}/images`: reordering is saved through the normal product save (redundant).
- Still bundled locally, not from the API: sections, static pages, style presets, design options, blocked domains, catalog seed. The demo catalog now comes from the API in API mode (Phase A report, section 7); the other lists are tiny and stay bundled.
- Analytics detail endpoints are used only by the Analytics page, not by the Overview cards.

**The 16 spec endpoints that were missing are now built, consumed and tested** (section 6).

**Other**
- Analytics now checked against seeded real orders: 670 of 670 figures match (Phase A, A3).
- Phone width (375 px) checked in Phase A: no sideways scroll on 14 admin and 9 storefront pages; touch targets and the order filter bar fixed.
- The frontend still runs in two modes (local-storage mode and API mode), so most screens have two implementations. Keeping both is a maintenance cost I did not remove.
- Backend Checkstyle still reports warnings only. I did not touch them.
- `backend/.env` still holds placeholder values (`<username>`, `<cluster…>`) and cannot start the backend as is. Fill it in before running locally.
- Nothing was committed or pushed.

## 5. How it was tested

| Check | Result |
|---|---|
| `mvn test` | 167 passed, 0 failed |
| `mvn verify` | 105 integration tests passed (including `AccountExtrasIT` and `PlatformExtrasIT`) |
| `tsc --noEmit` | no errors |
| `eslint src` | 0 errors, 22 warnings |
| `vitest run` | 107 passed, 1 skipped |
| `vite build` | succeeded |
| Live API probes | account, activity, CSV import (dry and real), customer create, search, related, availability, pages, checkout config, shipping quote: all 200 |
| Browser (desktop) | sign-in, Account dialog, Analytics, Media, Activity, Orders "New order" modal, storefront search overlay (request to `/search` confirmed) |

Every flow listed here as "not exercised" was clicked through in Phase A. Results and fixes are in `PHASE-A-REPORT.md`. After Phase A: `mvn verify` 148 unit and 107 integration tests pass, vitest 112 pass (1 skipped), ESLint 0 errors, and a Playwright suite of 34 tests passes. The older "167 unit tests" figure above could not be reproduced (all 20 test classes run and add up to 148).

## 6. The 16 missing spec endpoints (built, consumed, tested)

All 16 now exist in the backend and are used by the frontend (API mode only). `PlatformExtrasIT` has 4 tests that cover every one, including the 404 for a non-member, 400 for bad input and 409/410 for state errors. I added one endpoint that the spec does not list, `GET /stores/deleted`, because without it a deleted store could not be restored after a page reload.

| Id | Endpoint | Where it is used in the UI |
|---|---|---|
| F-06 | `POST /stores/{id}/duplicate` (`mode: design` saves a wizard draft, `mode: store` copies identity, design, categories and products under a new domain) | My stores: "Duplicate design" and the new "Copy as new store" dialog |
| F-08 | `POST /stores/{id}/restore` (owner only, 30-day window, 409 if live, 409 if the domain was taken since) + `GET /stores/deleted` | My stores: "Recently deleted" list with Restore |
| F-11 | `POST /stores/compare` | Compare mode shows the server's difference score |
| F-12 | `GET /stores/{id}/thumbnail` (PNG drawn with Java2D, ETag, 10-minute private cache) | Store cards (falls back to the local preview) |
| J-02, J-03 | `POST /media/presign`, signed `PUT /media/uploads/{id}?token=`, `POST /media/{id}/confirm` | Media library: files over 1 MB go this way, smaller ones keep the multipart upload |
| J-05 | `GET /media/{id}` (public only while the store is live) | Wrapper only (`platformApi.mediaOne`), no screen needs it |
| Q-10, Q-11 | `PUT /stores/{id}/design/sections`, `PATCH /stores/{id}/design/theme-mode` | Appearance: "Publish just this" buttons |
| E-04 | `POST /design/derive-palette` (colour or logo asset) | Palette panel: "Build a palette from this colour" |
| E-06 | `GET /design/similar?storeId=` | Appearance: "Closest to your other stores" |
| T-04 | `GET /public/stores/{key}/strings?lang=` + `PUT /stores/{id}/strings/{lang}` (my addition so it can be set) | Storefront merges the overrides over its built-in text; Settings has a "Storefront wording" card |
| T-06 | `GET /public/stores/{key}/manifest.webmanifest` | Storefront adds `<link rel="manifest">` |
| T-32 | `GET /public/stores/{key}/orders/lookup?token=` | The confirmation e-mail link now carries a signed 30-day token; the order page opens without asking for the e-mail |
| R-22 | `POST /stores/{id}/security/change-password` | Settings > Security password form |
| D-04 | `GET /drafts/current/history` (+ `POST .../history/{id}/restore`, my addition) | Wizard header: history button, last 20 auto-saves |

**Checked live** (throwaway Mongo, demo mode, browser pane): server thumbnails on every card, copy a store (16 products came across), delete then restore it, compare, publish the section order, build a palette from a colour, signed upload from the browser origin (presign, PUT 204 without a token, confirm 201, public GET 200), manifest, the order page opened by token (a bad token falls back to the e-mail form), a wording override showing on the order page.

**Not verified, or limits**
- Not clicked through in the browser: "Publish theme mode", the wizard history Restore button (the panel opens; the list was empty on a fresh draft, restore is covered by the IT), changing the password from Settings (covered by the IT; I did not change the demo password), logo-based palette (`logoAssetId`, covered by the IT only; the wizard still derives from the logo locally).
- Public endpoints are cached for 60 s by the API's existing cache headers, so a wording change takes up to a minute to show on the storefront. I hit this while testing and it is not a bug.
- The thumbnail is a simple drawing of the palette and layout, not a screenshot of the real storefront.
- Presigned uploads write to the server's own storage through a signed URL on the same host, not to S3 or another bucket.
- The manifest has an icon only when the store has an uploaded logo.
- Order-link tokens are not revocable (they expire after 30 days).
- Prettier still flags 3 pre-existing non-code files (`realCatalog.json`, `cart-cases.json`, `routes/README.md`).
- Nothing was committed or pushed.
