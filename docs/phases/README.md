# Backend delivery plan: 7 phases

Reference spec (big, read only the sections a phase points to): `../BACKEND-API.md`.
Backend repo: `C:\Users\ops\Desktop\Nouveau dossier (12)\backend` (Spring Boot 3.5, Java 21, Mongo, Redis).
Frontend repo: `C:\Users\ops\Desktop\Nouveau dossier (12)\screenshot-perfect` (TanStack Start, Zustand, Vite on :8081).
Backend dev port: **8090** (8080 is taken on this machine).

| # | File | Delivers | Frontend screens that go live |
| - | --- | --- | --- |
| 0 | `phase-0-foundation-auth.md` | Error format, CORS, paging helper, full auth (reset, change pwd, sessions), API client | Sign in / sign up, session survives reload |
| 1 | `phase-1-stores-reference.md` | Stores + membership, reference data, wizard drafts, create store (no provisioning yet) | Wizard, My stores |
| 2 | `phase-2-catalog-admin.md` | Products, categories, customers, discounts, media | Admin: Products, Categories, Customers, Discounts |
| 3 | `phase-3-storefront-orders.md` | Public storefront API, cart pricing, checkout, orders admin | Storefront, checkout, Admin: Orders |
| 4 | `phase-4-dashboard-design-settings.md` | Analytics, notifications, search, design publish/history, settings, team | Admin: Overview, Appearance, Settings, Ctrl+K |
| 5 | `phase-5-provisioning-domains-export.md` | Provisioning job + SSE, domains/DNS/SSL, credentials, ZIP export | Provisioning, Success, Domain page |
| 6 | `phase-6-shoppers-engagement-ops.md` | Shopper accounts, reviews, wishlist, newsletter, contact, super-admin, webhooks | Storefront account, reviews, ops |

## Rules for every phase (the gate)

A phase is **delivered only when all of this is true**. Do not start the next phase before.

1. **Backend**: `./mvnw verify` green (unit + MockMvc + Testcontainers-Mongo integration), Checkstyle clean.
2. **Contract**: Postman collection folder for the phase added to `backend/postman/` and `postman collection run` passes against a locally running API.
3. **Tenant safety** (from phase 1 on): a test proves user B gets `404` on user A's store resources.
4. **Frontend consumption**: the screens listed in the table use the real API (`VITE_API_BASE_URL` set), no localStorage fallback for that data. `node node_modules/typescript/bin/tsc --noEmit` and `node node_modules/vitest/vitest.mjs run` green.
5. **Browser check**: drive the flow in the browser pane, with the API running, and confirm the screens work at 375px and 1280px. Report anything not verified.
6. **Docs**: tick the phase's checklist, update endpoint status in `BACKEND-API.md` (`exists`), no secrets committed (never read or print `.env`).
7. **Deliver**: write a short report (what shipped, test output summary, known gaps) and wait for the user's OK before the next phase. Do not commit or push unless asked.

## How to use these files with Claude (token-cheap)

Open a fresh session per phase and say: `Read docs/phases/phase-N-*.md and execute it, prompts A to D in order.`
Each file is self-contained. Pull payload details only when needed: `grep -n "L-04" docs/BACKEND-API.md` then read that section.

## Conventions every phase follows

- Package layout in the backend: `com.attia.advanced_auth_api.<feature>.{controller,service,repository,document,dto}`; keep existing auth where it is.
- Reuse `ApiResponse<T>`, `ProblemDetail`, `AuditService`, `RateLimitingFilter`, `MongoIndexInitializer` (add indexes there).
- Every store-scoped query takes `storeId` from the path plus a membership check, never from the body.
- Money is `BigDecimal` in the store currency; ids are ObjectId hex strings; times are ISO-8601 UTC.
- Frontend: server data via TanStack Query hooks in `src/api/*`, one client in `src/api/client.ts`; Zustand keeps UI state only.
