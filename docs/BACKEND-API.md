# Storefront Studio — Backend API Specification

> Complete endpoint catalogue derived from what the **frontend actually does today** (wizard, provisioning, success screen, My stores, storefront, admin dashboard, ZIP export), plus the endpoints the existing **`backend/`** (Spring Boot auth API) already provides and the ones it still needs.
>
> Audience: whoever implements the backend and then wires the frontend to it. Every endpoint has an ID (`A-01`, `K-14`…) so pull requests, Postman requests and frontend tasks can reference it.

---

## Table of contents

1. [Current state of `backend/`](#1-current-state-of-backend)
2. [Architecture decisions](#2-architecture-decisions)
3. [Conventions](#3-conventions)
4. [Data model (MongoDB collections)](#4-data-model-mongodb-collections)
5. [Endpoint catalogue](#5-endpoint-catalogue)
   - [A. Auth (platform accounts)](#a-auth-platform-accounts)
   - [B. Platform account](#b-platform-account-profile)
   - [C. Reference data](#c-reference-data)
   - [D. Wizard drafts](#d-wizard-drafts)
   - [E. Design engine](#e-design-engine)
   - [F. Stores (tenants)](#f-stores-tenants)
   - [G. Provisioning](#g-provisioning)
   - [H. Domains, DNS and SSL](#h-domains-dns-and-ssl)
   - [I. Success screen, credentials and export](#i-success-screen-credentials-and-export)
   - [J. Media](#j-media)
   - [K. Store admin: dashboard](#k-store-admin-overview-and-analytics)
   - [L. Store admin: orders](#l-store-admin-orders)
   - [M. Store admin: products](#m-store-admin-products)
   - [N. Store admin: categories](#n-store-admin-categories)
   - [O. Store admin: customers](#o-store-admin-customers)
   - [P. Store admin: discounts](#p-store-admin-discounts)
   - [Q. Store admin: appearance](#q-store-admin-appearance-design-publish-history)
   - [R. Store admin: settings, team, security](#r-store-admin-settings-team-and-security)
   - [S. Store admin: notifications, search, audit](#s-store-admin-notifications-command-palette-audit)
   - [T. Public storefront](#t-public-storefront-shopper-facing)
   - [U. Shopper accounts](#u-shopper-accounts)
   - [V. Platform super-admin](#v-platform-super-admin)
   - [W. System, webhooks, events](#w-system-webhooks-events)
6. [Frontend feature → endpoint map](#6-frontend-feature--endpoint-map)
7. [Wiring the frontend to the backend](#7-wiring-the-frontend-to-the-backend)
8. [Validation rules to port from the frontend](#8-validation-rules-to-port-from-the-frontend)
9. [Security, rate limits and permissions](#9-security-rate-limits-and-permissions)
10. [Indexes](#10-indexes)
11. [Suggested build order](#11-suggested-build-order)
12. [Appendix: payload examples and enums](#12-appendix-payload-examples-and-enums)

---

## 1. Current state of `backend/`

An audit of `C:\Users\ops\Desktop\Nouveau dossier (12)\backend` (artifact `advanced-auth-api`, package `com.attia.advanced_auth_api`).

| Area | What exists |
| --- | --- |
| Stack | Spring Boot 3.5.11, Java 21 (virtual threads on), MongoDB (Atlas), Redis, Spring Security, JJWT (RS256), Bucket4j (+Redis), MapStruct, Lombok, springdoc OpenAPI, Actuator, spring-dotenv |
| Controllers | **One**: `AuthController` at `/api/v1/auth` |
| Endpoints | `POST /register`, `POST /login`, `POST /refresh`, `POST /logout`, `GET /me` |
| Tokens | Access token (JWT RS256) returned in the JSON body and sent as `Authorization: Bearer`. Refresh token in an **HttpOnly** cookie `refresh_token`, `SameSite=Strict`, `Path=/api/v1/auth`, `Secure` unless `app.env` is dev. Refresh tokens stored hashed (SHA-256) in Mongo and rotated on refresh. Logout blacklists the access token (Redis). |
| Protection | Bucket4j login rate limit, account lockout after `MAX_LOGIN_ATTEMPTS` for `ACCOUNT_LOCK_DURATION_MINUTES`, audit logging (`REGISTER`, `LOGIN`, `LOGIN_FAILED`, `LOGOUT`, `REFRESH`), security headers (HSTS, `default-src 'self'` CSP, no framing, no-referrer), stateless sessions, CORS from `ALLOWED_ORIGINS` with credentials |
| Documents | `users` (`email`, `passwordHash`, `role` USER/ADMIN, `enabled`, `locked`, `failedAttempts`, `lockExpiresAt`, timestamps), `refresh_tokens`, `audit_logs` |
| Envelope | `ApiResponse<T> { success, message, data, timestamp }` for success; RFC 7807 `ProblemDetail` for errors (400 validation, `ResponseStatusException`, 500 generic) |
| Public routes | `register`, `login`, `refresh`, Swagger UI (`/swagger-ui.html`, `/api-docs/**`), `/actuator/health`, `/actuator/info` |
| Tests / CI | MockMvc `AuthControllerTest`, `AuthServiceTest`, GitHub Actions (build, Checkstyle/SpotBugs, OWASP, JaCoCo, Docker+Trivy), a Postman collection in `backend/postman/` |
| Password rule | `^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}$` |

**Gaps relative to the frontend** (everything in sections 5.B – 5.W): there is no store/tenant concept, no catalogue, orders, customers, discounts, design, domains, media, provisioning, export, shopper accounts or analytics. Of the auth features the admin Settings page shows, password reset, e-mail verification, change password and session management were added in **phase 0** (A-06 … A-13). 2FA (A-14 … A-18) was added in **phase 4**.

> **Phase 4 delivered (exists in `backend/`):** K-00…K-11 (K-07…K-10 derived/simulated), S-01…S-06 incl. the SSE stream, Q-01…Q-07, Q-09, E-05, E-07, R-01…R-06, R-10…R-14, R-20/R-21, A-14…A-18. **Not built:** Q-10…Q-12, E-04, E-06, R-22, S-07. See `docs/phases/status.md` for the known gaps.

> **Phase 6 delivered (exists in `backend/`):** U-01…U-13, T-21…T-28 (carts with TTL), T-40…T-43, T-50…T-57, T-60, the store inboxes (reviews moderation, newsletter, contact, `inbox/summary`), K-07…K-10 on real events (daily rollup job, `visitorsSimulated=false`), V-01…V-12, outbound webhooks R-30…R-32 and inbound W-10…W-12, B-07/O-06/U-12/U-13 (GDPR), Swagger off under the `prod` profile. **Not built:** T-57 (share links). Details and the signature format: `backend/README.md` (Phase 6). Shopper tokens use `aud=shopper:{storeId}` and the `sf_refresh` cookie; platform and shopper tokens never authenticate each other's routes. The only route to the `ADMIN` role is the `ADMIN_EMAILS` environment variable (a verified account with a listed e-mail). B-07 is a synchronous JSON export, not a job.

Nothing in this document requires removing existing behaviour; the existing five endpoints keep their behaviour (`A-01` … `A-05`); phase 0 only added fields to them.

### 1.1 Already built: do NOT re-implement

Everything below exists in `backend/` and works. Reuse it; only extend where the note says so.

| Area | File(s) | What is done | Extend? |
| --- | --- | --- | --- |
| Register / login / refresh / logout / me | `controller/AuthController`, `service/AuthService` | A-01 … A-05 incl. refresh rotation, HttpOnly cookie, lockout (423) | Only add the optional fields in A-01/A-02/A-05 (`fullName`, `twoFactorRequired`, `stores[]`) |
| JWT RS256 | `util/JwtTokenProvider`, `config/JwtProperties` | Sign/verify, expiry from env, `getExpiration` | Add `aud` claim for shopper tokens later |
| JWT request filter | `filter/JwtAuthenticationFilter` | Bearer parsing, blacklist check, sets `AuthenticatedUser` | No |
| Access-token blacklist | `service/TokenBlacklistService` | Redis key `blacklist:<token>` with TTL = remaining token life | No |
| Refresh tokens | `document/RefreshTokenDocument`, repo | SHA-256 hashed, `revoked`, TTL index on `expiresAt`, unique hash | **Done (phase 0)**: `family` (= session id), `ip`, `userAgent`, `sessionStartedAt`, `lastUsedAt`, `rotatedAt`; index `(userId,family)`. Access and refresh JWTs now carry a unique `jti` (without it two tokens minted in the same second were identical and broke the unique hash index) |
| Password hashing | `SecurityConfig` | BCrypt, strength from `BCRYPT_STRENGTH` | No |
| Account lockout | `AuthService` | `failedAttempts`, `locked`, `lockExpiresAt`, `MAX_LOGIN_ATTEMPTS`, `ACCOUNT_LOCK_DURATION_MINUTES` | No |
| Login rate limit | `filter/RateLimitingFilter`, `config/RateLimitConfig` | Bucket4j on Redis (Lettuce), **5 req/min per client IP on `POST /api/v1/auth/login` only**; 429 problem+json; honours `X-Forwarded-For` | **Done for phase 0**: login 5/min/IP, register 5/h/IP, forgot-password 3/h per IP+email (`Retry-After` header on every 429). Still to add: the limits in 9.1 for orders, newsletter… |
| Audit log | `document/AuditLogDocument`, `service/AuditService` | `REGISTER, LOGIN, LOGIN_FAILED, LOGOUT, REFRESH`; **90-day TTL** index | Phase 0 added `REFRESH_REUSE_DETECTED, PASSWORD_CHANGED, PASSWORD_RESET_REQUESTED, PASSWORD_RESET, EMAIL_VERIFIED, SESSION_REVOKED`. The rest of 12.3 and `storeId` are still to do |
| Error handling | `exception/GlobalExceptionHandler` | `ProblemDetail` for 400 validation, `ResponseStatusException`, 500 | **Done (phase 0)**: every problem body has `code`, `errors[]`, `requestId`; `type` is `/errors/<kebab-code>`. Throw `ApiException(status, ErrorCode, detail)` for new errors |
| Response envelope | `dto/ApiResponse` | `{ success, message, data, timestamp }` | No |
| DTOs | `RegisterRequest`, `LoginRequest`, `AuthResponse`, `UserResponse` | Bean-validated | **Done (phase 0)**: `fullName` on register, `fullName` + `emailVerified` + `stores[]` on `UserResponse`; new `PageResponse<T>` and `PageRequestParams` |
| Security headers / CORS / sessions | `config/SecurityConfig`, `SecurityProperties` | HSTS, CSP `default-src 'self'`, frame deny, stateless, CORS from `ALLOWED_ORIGINS` with credentials | `ALLOWED_ORIGINS` must include `http://localhost:8081` (set it in your own `.env`; only `.env.example` was updated). CORS now allows `X-Request-Id, Idempotency-Key, If-Match, X-Store-Domain, Accept-Language` and exposes `X-Request-Id, Retry-After, ETag`. Cookie stays `SameSite=Strict` (use a same-site proxy in production, see 2.5) |
| Mongo indexes | `config/MongoIndexInitializer` | `users.email` unique; refresh `tokenHash` unique, `expiresAt` TTL, `(userId,revoked)`; audit TTL + `(userId,createdAt)` | Phase 0 added `refresh_tokens(userId,family)` and unique-hash + TTL + user indexes on `password_resets` and `email_verifications`. Section 10 indexes still to add |
| Redis / Mongo config | `RedisConfig`, `MongoConfig` | Connections, templates | No |
| Async executor | `config/AsyncConfig` | Thread pool for `@Async` work (use it for e-mails and jobs) | No |
| Virtual threads | `application.yaml` | `spring.threads.virtual.enabled: true` | No |
| Response compression | `application.yaml` | gzip for JSON ≥ 1 KB | No |
| Actuator | `config/ActuatorProperties` | `health` + `info` public, rest basic-auth (`ACTUATOR_*`), health details hidden (= W-01…W-03) | No |
| OpenAPI | springdoc | `/swagger-ui.html`, `/api-docs` (= W-04) | Disable in prod; add tags per feature |
| Config via env | `.env.example`, spring-dotenv | `APP_*, DB_*, JWT_*, REDIS_*, BCRYPT_STRENGTH, ALLOWED_ORIGINS, MAX_LOGIN_ATTEMPTS, ACCOUNT_LOCK_DURATION_MINUTES, ACTUATOR_*` | Phase 0 added `FRONTEND_BASE_URL` (used in mail links, default `http://localhost:8081`); `APP_PORT=8090` in `.env.example`. Still to add: `DEMO_MODE`, real mail, storage and payment variables |
| Containers | `Dockerfile`, `docker-compose.yml` | App image + Redis 7 with volume (Mongo is Atlas) | Add a local Mongo service for dev if wanted |
| CI | `.github/workflows/code-review.yml` | Build/test (Java 21), Checkstyle, SpotBugs, OWASP dependency check, JaCoCo, Docker build + Trivy | No |
| Static analysis | `checkstyle.xml` | Style rules | No |
| Tests | `AuthControllerTest` (login cookie, register, refresh cookie, logout clears cookie, me), `AuthServiceTest` (register, duplicate email, login success, wrong password lockout, refresh rotation…), context-load test | Pattern to copy for every new module | Add Testcontainers-Mongo tests for tenant isolation |
| Postman | `postman/advanced-auth-api.postman_collection.json` | Register 200/409/400, Login 200/401, Me 200/401, Refresh 200 + reuse 401, Logout, Lock account 423, Rate limit 429 | **Phase 0 folder added** (groups 0.A – 0.I, 80 requests, 127 assertions; the old requests now assert too and use a random `X-Forwarded-For` so the per-IP limits do not leak between runs). `baseUrl` is `http://localhost:8090`. Add one folder per new module |

**So of the ≈ 300 endpoints in this document, A-01 … A-13 plus W-01 … W-06 are done. Everything else is new work.** The cross-cutting plumbing (JWT, blacklist, refresh rotation, lockout, rate limiter, audit, problem+json, CI) is also done and only needs small extensions listed in the last column.

### 1.2 Frontend entry point has changed

The landing page was removed. `/` is now the **sign in / sign up** page, and `/stores`, `/create` and `/create/*` require a signed-in user (otherwise they redirect to `/`). After auth the user lands on **My stores**. The public storefront (`/site/:storeId/*`) and its admin remain reachable without a platform session (the store admin has its own login today).

The platform auth is wired for the backend (phase 0 done): set `VITE_API_BASE_URL` (for example `http://localhost:8090`) and `src/api/client.ts` (single-flight refresh on 401, `ApiError`, `X-Request-Id`, `Idempotency-Key` helper) is used by `src/lib/auth/session.ts`, which keeps the access token in memory, calls `/auth/refresh` then `/auth/me` on start and keeps no `localStorage` copy in this mode. Without that variable it uses a local browser account (plus the public demo account), so the app keeps working offline.

Consequences for this spec:

- Landing-only needs disappear: `C-13` (combinations counter) and the landing gallery rows in 6.1 are no longer required.
- `A-01`/`A-02` are now the **first** call of the product: the sign-up form sends `{ email, password }` (name is collected but only sent once the optional `fullName` field exists).
- `A-03` (silent refresh on page load) and `A-05` (`/auth/me`) should be called by the frontend on start so a reload keeps the user signed in. The current local mode persists the session in `localStorage`; in API mode only the refresh cookie must persist.

---

## 2. Architecture decisions

### 2.1 Multi-tenancy

The frontend is a **platform that generates stores**. Each generated store has its own storefront, admin and customers.

- **Platform account** = a row in the existing `users` collection (role `USER`, or `ADMIN` for platform staff). It signs in through `/api/v1/auth/*`.
- **Store** = a tenant document in `stores`. A user can own several stores (the frontend's *My stores* page).
- **Store membership** = a row in `store_members` linking a user to a store with a store role (`OWNER`, `MANAGER`, `SUPPORT`; matches `settings.team[].role` in the frontend).
- **Store admin login**: today the frontend asks for the store's admin email and password directly. With the backend this becomes: sign in with the platform account → the API checks a membership for that `storeId`. The admin UI keeps its own login screen; it just calls `/auth/login` and then `GET /stores/{storeId}` and gets `403` if the account has no membership.
- **Shoppers** (customers of a generated store) are a **separate identity space** (`shoppers` collection, section U), never mixed with `users`. A shopper token carries `storeId` and is not accepted on platform or admin routes.

### 2.2 Three route families

| Family | Prefix | Caller | Auth |
| --- | --- | --- | --- |
| Platform + admin | `/api/v1/…` and `/api/v1/stores/{storeId}/…` | Wizard, My stores, admin dashboard | Platform JWT + membership/role check |
| Public storefront | `/api/v1/public/stores/{storeKey}/…` | Generated storefront (browser, standalone export) | None, or shopper JWT for account routes |
| System | `/actuator/*`, `/api-docs`, webhooks | Ops, providers | Basic auth / signature |

`{storeKey}` accepts the store **id**, the store **slug**, or the **domain** (`roseparfum.com`). The frontend already addresses stores by id (`/site/:storeId`) and shows the domain in the browser frame, so all three must resolve. A request may also send `X-Store-Domain` (used by the standalone export, which only knows its own domain).

### 2.3 Roles and permissions

| Role | Scope | Can |
| --- | --- | --- |
| `ADMIN` (platform) | Whole platform | Section V, impersonate (audit logged), suspend stores |
| `USER` (platform) | Own account | Create stores, list own stores |
| `OWNER` (store) | One store | Everything in that store incl. delete store, team, domain, danger zone |
| `MANAGER` (store) | One store | Orders, products, categories, customers, discounts, appearance, settings except team/domain/delete |
| `SUPPORT` (store) | One store | Read everything, update orders (status, note, tracking), customers read; no catalogue/design/settings writes |
| `SHOPPER` | One store | Own profile, own orders, wishlist, addresses |

Full matrix in [section 9.2](#92-store-permission-matrix).

### 2.4 Asynchronous work

Provisioning (12 steps), DNS verification, SSL issuance and ZIP export are **jobs**. They return `202 Accepted` with a `jobId`, can be polled (`GET …/jobs/{jobId}`) and streamed over **SSE**. The frontend's `pipeline.ts` already models each step as an async function "so a real service can replace the timers later".

### 2.5 Cookies and CORS (important for the Netlify deployment)

The existing refresh cookie is `SameSite=Strict; Path=/api/v1/auth`. A frontend on `*.netlify.app` calling an API on another site will **not** send it. Choose one:

1. **Proxy (recommended)**: serve the API under the same site, e.g. Netlify redirect `/api/* → https://api.example.com/api/:splat` (status 200). Cookie stays first-party; keep `Strict`.
2. **Cross-site cookie**: change to `SameSite=None; Secure` and keep `allowCredentials`; add the exact frontend origins to `ALLOWED_ORIGINS` (no wildcards with credentials).

For local dev add `http://localhost:8081` (Vite) to `ALLOWED_ORIGINS`.

---

## 3. Conventions

### 3.1 Base URL and versioning

`/api/v1`. Breaking changes → `/api/v2`. Additive changes stay in `v1`.

### 3.2 Success envelope (existing)

```json
{ "success": true, "message": "Login successful", "data": { }, "timestamp": "2026-12-18T09:57:00Z" }
```

List endpoints put the page in `data`:

```json
{ "success": true, "message": "OK", "data": { "items": [ ], "page": 1, "pageSize": 20, "total": 134, "totalPages": 7 }, "timestamp": "…" }
```

### 3.3 Error format (existing RFC 7807, extended)

```json
{
  "type": "https://yourapp.com/errors/validation",
  "title": "Bad Request",
  "status": 400,
  "detail": "price: must be greater than or equal to 0",
  "instance": "/api/v1/stores/66f…/products",
  "code": "VALIDATION_FAILED",
  "errors": [ { "field": "price", "message": "must be greater than or equal to 0" } ]
}
```

`code` is a stable machine-readable string (catalogue in [12.4](#124-error-code-catalogue)). The frontend should switch on `code`, never on `detail`.

| Status | Meaning |
| --- | --- |
| 400 | Validation or malformed request |
| 401 | Missing / expired / blacklisted token |
| 403 | Authenticated but not allowed (no membership, role too low, store suspended) |
| 404 | Unknown id or slug, or resource belongs to another store (never leak existence across tenants) |
| 409 | Conflict (duplicate email, slug taken, SKU taken, domain taken, discount code taken, stale `If-Match`) |
| 410 | Credentials already revealed, expired link |
| 422 | Semantically invalid (coupon not applicable, insufficient stock, publish a design that fails contrast) |
| 423 | Account locked |
| 429 | Rate limited (`Retry-After` header) |
| 5xx | Server error (`code: INTERNAL_ERROR`, never a stack trace) |

### 3.4 Pagination, sorting, filtering

Query params on every list: `page` (1-based, default 1), `pageSize` (default 20, max 100), `sort` (`field` or `-field`, comma separated), `q` (free text). Filters are plain params (`status=pending,confirmed`). The admin tables (orders, products, customers) currently paginate client-side; keep these names so the move is mechanical.

### 3.5 Types

- **IDs**: Mongo ObjectId as 24-char hex string. (The frontend invents ids like `prod-3`, `order-web-ab12cd34`; the API returns its own and the client must stop generating ids.)
- **Time**: ISO-8601 UTC strings (`Instant`). The frontend currently holds epoch milliseconds (`createdAt: number`); add a tiny mapper `Date.parse(...)` at the API client boundary.
- **Money**: decimal number with 2 decimals in the **store currency** (`USD`, `EUR`, `TND`, `MAD`, `DZD`, `AED`, `SAR`). Store as `Decimal128`/integer minor units internally; expose `number`. Currency never changes after the first order (see `F-05`).
- **Language**: `en`, `fr`, `ar`. User-facing strings that depend on language are stored in the store's language; the API does not translate.
- **Colours**: `#rrggbb`.
- **Slugs**: `^[a-z0-9]+(?:-[a-z0-9]+)*$`, max 80.

### 3.6 Concurrency and idempotency

- Mutable aggregates (`store`, `product`, `design`, `order`) return an `ETag` (version). Writers may send `If-Match`; a stale value returns `409 STALE_VERSION`.
- `POST` endpoints that create money-relevant resources (`T-30 checkout`, `L-…` refunds, `F-01 create store`) accept `Idempotency-Key`. Same key + same body within 24 h returns the original response.

### 3.7 Headers

| Header | Direction | Purpose |
| --- | --- | --- |
| `Authorization: Bearer <jwt>` | req | Platform or shopper access token |
| `X-Store-Domain` | req | Store resolution for standalone export / custom domains |
| `Idempotency-Key` | req | See 3.6 |
| `If-Match` / `ETag` | both | Optimistic locking |
| `X-Request-Id` | both | Correlation id (echoed, logged, put in problem `instance`) |
| `Retry-After` | res | On 429 / 423 |
| `Accept-Language` | req | Only used for error `title` localisation (optional) |

---

## 4. Data model (MongoDB collections)

Field names mirror `src/types/store.ts` so frontend types can be reused. `*` = required. Audit fields (`createdAt`, `updatedAt`, `createdBy`) are on everything and omitted below.

### 4.1 Platform

**`users`** (existing): `email*` (unique, lowercase), `passwordHash*`, `role*` (`USER|ADMIN`), `enabled`, `locked`, `failedAttempts`, `lockExpiresAt`, **new:** `fullName`, `emailVerified`, `emailVerifiedAt`, `twoFactor { enabled, secretEnc, recoveryCodesHash[] }`, `lastLoginAt`, `locale`, `deletedAt`.

**`refresh_tokens`** (existing): `userId*`, `tokenHash*`, `expiresAt*`, `revoked`, `ip`, `userAgent`, **new:** `family` (rotation family id, to detect reuse), `lastUsedAt`, `deviceLabel`.

**`audit_logs`** (existing, extended): `actorType` (`USER|SHOPPER|SYSTEM`), `actorId`, `storeId?`, `action*` (see 12.3), `targetType`, `targetId`, `ip`, `userAgent`, `meta{}`.

**`password_resets`**: `userId*`, `tokenHash*`, `expiresAt*`, `usedAt`.
**`email_verifications`**: `userId*`, `tokenHash*`, `expiresAt*`, `usedAt`.

### 4.2 Stores

**`stores`**
```
_id, ownerId*, slug* (unique), status* (provisioning|live|suspended|deleted),
identity { name*, slogan(≤80), description, logoAssetId, logoDataUrl?, logoMode (upload|generated-monogram|generated-wordmark),
           businessType*, language*, currency*, country, email, phone, socials{instagram,facebook,tiktok,whatsapp} },
domain { name* (unique when verified), mode (bought-elsewhere|bought-through-platform), registrar, dnsStatus (pending|propagating|verified),
         sslStatus (pending|issued), verifiedAt, sslIssuedAt, dnsToken },
design (see 4.3), publishedDesignVersion,
settings (see 4.4), counters { orderSeq, productSeq },
provisioning { jobId, completedAt },
credentialsRevealedAt, version
```

**`store_members`**: `storeId*`, `userId*`, `role*` (`OWNER|MANAGER|SUPPORT`), `invitedBy`, `status` (`active|invited|revoked`), `inviteTokenHash`, `inviteExpiresAt`. Unique `(storeId,userId)`.

### 4.3 Design

**`store_designs`** (one document per saved version):
`storeId*`, `version*` (int, increasing), `state*` (`draft|published|archived`), `config*` (the entire `DesignConfig` object: `seed`, `stylePreset`, `palette{13 tokens}`, `darkMode`, `typography`, `shape`, `layout`, `surface`, `motion`, `components{button,productCard,input,badge,cart,nav}`, `sections[{id,enabled,variant}]`, `content{heroTitle,heroSubtitle,heroCta,announcement}`), `uniquenessScore`, `publishedAt`, `publishedBy`, `note`.

The store's live design is `stores.publishedDesignVersion`. The Appearance editor edits the single `draft` row; *Publish* promotes it (and the previous published row becomes history = the frontend's `settings.designHistory`).

### 4.4 Settings (embedded in `stores.settings`)

`taxRate`, `shippingFlatRate`, `freeShippingOver`, `pickupEnabled`, `paymentMethods[]`, `pages[]`, `footerText`, `socials`, `notificationEmail`, `checkoutStyle` (`one-page|three-step`), `legal{about,contact,shipping,returns,privacy,terms,faq}`, `twoFactorRequired`.

### 4.5 Commerce (all documents carry `storeId*` and are always queried with it)

**`categories`**: `name*`, `slug*` (unique per store), `description`, `imageAssetId`/`art`, `position`, `visible`.

**`products`**: `title*`, `slug*` (unique per store), `description`, `price*`, `compareAtPrice`, `stock*`, `sku*` (unique per store), `categoryId*`, `images[{assetId?, url?, art?, alt, position}]`, `tags[]`, `rating`, `reviewCount`, `variants[{id,name,options[]}]`, `status*` (`active|draft|archived`), `seoTitle`, `seoDescription`, `lowStockThreshold`, `deletedAt`.

**`customers`**: `name*`, `email*` (unique per store), `phone`, `address`, `shopperId?`, `marketingOptIn`, `notes`, `tags[]`, aggregates `ordersCount`, `totalSpent`, `lastOrderAt`.

**`orders`**:
```
number* (e.g. "#1081", sequence per store), customerId*, customerName, email, phone,
lines[{productId*, title*, price*, quantity*, selections{}, sku, image}],
status* (pending|confirmed|shipped|delivered|cancelled),
paymentMethod, paymentStatus* (pending|paid|refunded),
shippingAddress{address,city,country,postalCode}, delivery (standard|pickup),
subtotal, discount, shipping, tax, total, coupon, currency,
timeline[{status, at, note, actorId?}], internalNote, trackingNumber, carrier,
idempotencyKey, source (storefront|admin), placedAt
```

**`discounts`**: `code*` (unique per store, uppercase), `type*` (`percentage|fixed|shipping`), `value*`, `minimum`, `expiresAt`, `usageLimit` (**0 = unlimited**), `used`, `active`.

**`carts`** (optional server carts): `storeId`, `shopperId?`, `sessionId?`, `lines[{productId, quantity, selections}]`, `couponCode`, `expiresAt` (TTL).
**`wishlists`**: `storeId`, `shopperId?`/`sessionId?`, `productIds[]`.
**`reviews`**: `productId`, `shopperId?`, `name`, `rating(1-5)`, `title`, `body`, `status` (`pending|approved|rejected`), `verifiedPurchase`.
**`newsletter_subscribers`**: `storeId`, `email` (unique per store), `status`, `source`, `confirmedAt`.
**`contact_messages`**: `storeId`, `name`, `email`, `message`, `status` (`new|read|archived`).
**`stock_alerts`**: `storeId`, `productId`, `email`.

### 4.6 Shoppers

**`shoppers`**: `storeId*`, `email*` (unique per store), `passwordHash*`, `name`, `phone`, `addresses[]`, `emailVerified`, lockout fields (same as users). **`shopper_refresh_tokens`** mirrors `refresh_tokens`.

### 4.7 Platform services

**`media_assets`**: `storeId?`, `ownerId*`, `kind` (`logo|product|category|hero|other`), `mime`, `bytes`, `width`, `height`, `storageKey`, `url`, `sha256`, `alt`.
**`jobs`**: `type` (`provision|dns-verify|ssl-issue|export`), `storeId`, `state` (`queued|running|waiting|succeeded|failed|cancelled`), `steps[{id,label,state,startedAt,endedAt}]`, `log[]`, `result{}`, `error`.
**`wizard_drafts`**: `userId*` (unique), `data*` (the `WizardData` object **without** the password), `step`, `updatedAt`.
**`notifications`**: `storeId`, `userId?`, `type` (`order.new|stock.low|domain.verified|…`), `title`, `body`, `link`, `readAt`.
**`analytics_events`**: `storeId`, `type`, `sessionId`, `path`, `productId?`, `at` (TTL 400 d; rolled up daily into `analytics_daily`).
**`exports`**: `storeId`, `jobId`, `options`, `storageKey`, `bytes`, `expiresAt`.
**`webhook_endpoints`** / **`webhook_deliveries`**: see section W.

---

## 5. Endpoint catalogue

Legend: **Auth** column — `public`, `user` (platform JWT), `member:ROLE+` (store membership with at least that role), `shopper`, `admin` (platform ADMIN), `basic` (actuator). **FE** = where the current frontend uses the behaviour.

### A. Auth (platform accounts)

| ID | Method & path | Auth | Status |
| --- | --- | --- | --- |
| A-01 | `POST /auth/register` | public | **exists** |
| A-02 | `POST /auth/login` | public | **exists** |
| A-03 | `POST /auth/refresh` | cookie | **exists** |
| A-04 | `POST /auth/logout` | user | **exists** |
| A-05 | `GET /auth/me` | user | **exists** |
| A-06 | `POST /auth/forgot-password` | public | **exists** |
| A-07 | `POST /auth/reset-password` | public | **exists** |
| A-08 | `POST /auth/change-password` | user | **exists** |
| A-09 | `POST /auth/verify-email` | public | **exists** |
| A-10 | `POST /auth/resend-verification` | user | **exists** |
| A-11 | `GET /auth/sessions` | user | **exists** |
| A-12 | `DELETE /auth/sessions/{sessionId}` | user | **exists** |
| A-13 | `POST /auth/logout-all` | user | **exists** |
| A-14 | `POST /auth/2fa/setup` | user | **exists** |
| A-15 | `POST /auth/2fa/enable` | user | **exists** |
| A-16 | `POST /auth/2fa/disable` | user | **exists** |
| A-17 | `POST /auth/login/2fa` | public (challenge token) | **exists** |
| A-18 | `POST /auth/2fa/recovery-codes` | user | **exists** |

**A-01 `POST /auth/register`** — create a platform account. FE: wizard last step creates the admin credentials; with the backend the wizard's "Admin" step becomes "create account or sign in".
Request `{ "email": "owner@maisonneroli.com", "password": "Neroli-48213-Secure!", "fullName": "Nadia Ben Salem" }` (`fullName` is a new optional field). Password must match the existing regex. Response `200` `UserResponse { id, email, role, createdAt }` (+ `fullName`, `emailVerified`). Errors: `400 VALIDATION_FAILED`, `409 EMAIL_TAKEN`, `429`.

**A-02 `POST /auth/login`** — `{ email, password }` → `AuthResponse { accessToken, user }` + `Set-Cookie: refresh_token`. If the user has 2FA enabled the response is `200 { "twoFactorRequired": true, "challengeToken": "…" }` and **no** cookie until A-17. Errors: `401 BAD_CREDENTIALS`, `423 ACCOUNT_LOCKED` (+ `Retry-After`), `429 RATE_LIMITED`. FE: admin login screen (`Login` in `AdminApp.tsx`), "Wrong email or password." message maps to `401`.

**A-03 `POST /auth/refresh`** — no body; cookie required. Rotates the refresh token (reuse of a rotated token revokes the whole `family`). FE: silent refresh on page load and on any `401`.

**A-04 `POST /auth/logout`** — blacklists the access token, revokes the refresh token, clears the cookie. FE: admin "Sign out".

**A-05 `GET /auth/me`** — current user. Extended response: `{ id, email, role, createdAt, fullName, emailVerified, twoFactorEnabled, stores: [{ storeId, name, role }] }` so the client knows memberships in one call.

**A-06 `POST /auth/forgot-password`** `{ email }` → always `202` (never reveals whether the email exists). A mail goes out through the `MailService` interface; the only implementation today is `LoggingMailService` (logs the link). Rate limit 3/h per IP + email. FE: "Forgot password?" on the sign-in card.
**A-07 `POST /auth/reset-password`** `{ token, newPassword }` → `204`. The token is single use and stored hashed (30 min TTL, `app.password-reset-ttl-minutes`). Revokes **all** sessions. `400 TOKEN_INVALID` (unknown or already used), `410 TOKEN_EXPIRED`, `400 VALIDATION_FAILED` (weak password, with `errors[]`). FE: `/reset-password?token=`.
**A-08 `POST /auth/change-password`** `{ currentPassword, newPassword }` → `204`; revokes every session except the current one. A wrong current password is `400 VALIDATION_FAILED` with `errors[{field:"currentPassword"}]` (deliberately **not** 401, so the client does not try to refresh) and does not count towards lockout. FE: "Change password" dialog in the nav (API mode only).
**A-09 `POST /auth/verify-email`** `{ token }` → `204`, same token rules as A-07 (24 h). **A-10 `POST /auth/resend-verification`** (no body) → `202`; `409 CONFLICT` if already verified. Register sends the first mail. FE: `/verify-email?token=` (added because the mail links point there).
**A-11 `GET /auth/sessions`** → `[ { id, ip, userAgent, deviceLabel, createdAt, lastUsedAt, current } ]` (inside the usual envelope). **A-12 `DELETE /auth/sessions/{id}`** → `204`, `404` for someone else's session. **A-13 `POST /auth/logout-all`** → `204`, revokes all except the current session. No frontend page uses A-11…A-13 yet (the `authApi` helpers exist).
**Refresh reuse:** presenting an already-rotated refresh token revokes the whole family and logs `REFRESH_REUSE_DETECTED`, except within a 10 s grace window (a lost race between two tabs), which is a plain `401` without revocation.
**Known limits:** access tokens stay valid for up to 15 min after their session is revoked (there is no per-user invalidation); `X-Forwarded-For` is trusted as sent, so the per-IP limits can be bypassed by spoofing unless a proxy overwrites it.
**Dev helper:** `GET /api/v1/dev/mail/latest?to=&kind=` returns the last logged link and token. It exists only under the `dev` profile (`APP_ENV=dev`) and is used by the Postman collection and the browser checks.

**A-14 `POST /auth/2fa/setup`** → `{ secret, otpauthUri, qrPngBase64 }` (TOTP). **A-15 `POST /auth/2fa/enable`** `{ code }` → `{ recoveryCodes: [10 strings] }` (shown once). **A-16 `POST /auth/2fa/disable`** `{ password, code }`. **A-17 `POST /auth/login/2fa`** `{ challengeToken, code | recoveryCode }` → same body as A-02. **A-18** regenerate recovery codes. FE: Settings → Security "Two-factor authentication" card (QR, code, recovery codes shown once) — **exists since phase 4**.

### B. Platform account (profile)

| ID | Method & path | Auth | Purpose |
| --- | --- | --- | --- |
| B-01 | `GET /account` | user | Profile + preferences |
| B-02 | `PATCH /account` | user | `{ fullName?, locale? }` |
| B-03 | `DELETE /account` | user | Delete account (requires password; blocked while owning live stores unless `?transferOrDelete=true`) |
| B-04 | `GET /account/invitations` | user | Pending store invitations |
| B-05 | `POST /account/invitations/{token}/accept` | user | Join a store as invited role |
| B-06 | `POST /account/invitations/{token}/decline` | user | |
| B-07 | `GET /account/export` | user | GDPR export of personal data (async job) |

### C. Reference data

Static, cacheable (`Cache-Control: public, max-age=3600`, `ETag`). They replace constants that are currently compiled into the frontend (`lib/data/*`, `lib/design/*`), so the platform can add a palette or business type without a frontend release. **Auth: public.**

| ID | Method & path | Returns | FE source |
| --- | --- | --- | --- |
| C-01 | `GET /reference/business-types` | `[ { id, label{en,fr,ar}, icon, defaultCategories[], sampleHero } ]` — the 10 types: `fashion, perfume-beauty, electronics, food-grocery, home-decor, jewelry, sports, books-stationery, kids-toys, general` | wizard step 1, `catalogSeeds` — **exists** |
| C-02 | `GET /reference/palettes` | 14 palettes with the 13 tokens and `isDark`, `contrastReport` | `lib/design/palettes` — **exists** |
| C-03 | `GET /reference/font-pairs` | 16 heading/body pairs with weights, scripts (Latin/Arabic), Google/Fontsource ids | `lib/design/fonts` — **exists** |
| C-04 | `GET /reference/style-presets` | 8 presets (`minimal, luxury, streetwear, organic, playful, brutalist, futuristic, vintage`) with the defaults each one applies | design step — **exists** |
| C-05 | `GET /reference/design-options` | Every enumerated option: headers (5), heroes (6), product card variants (8), grids (4), category styles (4), button shape × fill × size × hover × case, footers (4), cart styles (3), textures (5), image shapes (7), hover effects (5), dividers (6), shadows (6), promo/story/testimonials/USPs variants, input styles (4), badge styles (4), motion (3), density (4), container (4) | `DesignPanels` — **exists** |
| C-06 | `GET /reference/sections` | The 13 section ids and their variant counts: `announcement, header, hero, categories, products, promo, story, testimonials, features, instagram, newsletter, faq, footer` | section reorder UI — **exists** |
| C-07 | `GET /reference/currencies` | `TND, EUR, USD, MAD, DZD, AED, SAR` with symbol, decimals, locale, default tax hint | identity step — **exists** |
| C-08 | `GET /reference/countries` | Countries with ISO code, default currency, default language, phone prefix | `lib/data/countries` — **exists** |
| C-09 | `GET /reference/registrars` | Registrar list (Namecheap, GoDaddy, Cloudflare, OVH, Gandi, …) with DNS help links | domain step — **exists** |
| C-10 | `GET /reference/payment-methods` | Selectable methods (`Card, Cash on delivery, PayPal, Bank transfer, Apple Pay, D17 …`) | settings — **exists** |
| C-11 | `GET /reference/static-pages` | `about, contact, shipping, returns, privacy, terms, faq` with default templates per language | settings → pages — **exists** |
| C-12 | `GET /reference/catalog-seed?type=&language=&count=` | A seeded product/category set for a business type (real products and photos — what `generateCatalog` + `realCatalog.json` produce today). `count ∈ {0,8,16,24}` | wizard "products" step, success screen — **exists** |
| C-13 | `GET /reference/combinations` | **Optional** — `{ factors:[{name,options}], total }`. No longer needed: the landing page was removed | — |
| C-14 | `GET /reference/blocked-domains` | The platform-subdomain blocklist (`myshopify.com`, `wixsite.com`, `netlify.app`, …) | domain validator — **exists** |

### D. Wizard drafts

The wizard auto-saves one draft (`Save draft` button; `draft: WizardData | null` in the Zustand store).

| ID | Method & path | Auth | Body → Response |
| --- | --- | --- | --- |
| D-01 | `GET /drafts/current` | user | `WizardData` (without password) + `step`, or `404` — **exists** |
| D-02 | `PUT /drafts/current` | user | Full `WizardData` + `step` → `204`. Server strips any `admin.password` and rejects unknown keys. Throttle: 1 write/second. — **exists** (the 1 write/second throttle is not implemented yet) |
| D-03 | `DELETE /drafts/current` | user | `204` (after the store is created, or "Start over") — **exists** |
| D-04 | `GET /drafts/current/history` | user | Last 20 auto-saves (powers undo/redo across reloads; optional — in-session undo/redo stays client-side) |

### E. Design engine

Pure functions the frontend runs locally today (`surprise`, `computeUniqueness`, `contrast`, `derive`). Offering them server-side keeps scores consistent across stores and lets the standalone/API clients reuse them. The frontend can keep computing live in the browser and only call these for **authoritative** results (store creation, publish).

| ID | Method & path | Auth | Purpose |
| --- | --- | --- | --- |
| E-01 | `POST /design/surprise` | user | `{ design, seed?, scope: "all|palette|typography|layout|components|…", locked: ["palette", …], darkMode? }` → `{ design, seed }`. Deterministic for a given `seed` (mulberry32), enforces cohesion rules and AA contrast. FE: "Surprise me" per step and globally — **exists** |
| E-02 | `POST /design/uniqueness` | user | `{ design, compareWithStoreIds?: [] }` → `{ score: 0-100, breakdown[{factor,weight,delta}], mostSimilar:{storeId,name,similarity}, warnings[] }`. FE: Uniqueness meter, "warn under 60", Stores page — **exists** |
| E-03 | `POST /design/contrast` | user | `{ palette }` → pairs with ratio and WCAG AA/AAA pass/fail (`text/background`, `textMuted/background`, `primaryContrast/primary`, …) — **exists** |
| E-04 | `POST /design/derive-palette` | user | `{ color: "#a99cf4" }` or `{ logoAssetId }` → a full 13-token palette derived from one brand colour (FE: "Pick a brand colour" / extract from logo) |
| E-05 | `POST /design/validate` | user | Validates a full `DesignConfig` against the schema (zod equivalent): enums, ranges (radius 0-40, base size 14-17, line-height 1.2-1.9), section list completeness, AA contrast → `{ valid, errors[], warnings[] }` |
| E-06 | `GET /design/similar?storeId=` | user | Compare-mode data: pairwise similarity of the caller's stores |
| E-07 | `POST /design/preview-token` | member:MANAGER+ | `{ storeId, designId }` → `{ token, url, expiresAt }` so the public storefront can render an unpublished design (`?preview=token`). FE: Appearance live preview, "Preview in new tab" |

### F. Stores (tenants)

FE: **My stores** page (`/stores`), wizard "Create my store", store card actions (Open store, Admin, .zip, Duplicate design, Delete), compare mode.

| ID | Method & path | Auth | Purpose |
| --- | --- | --- | --- |
| F-01 | `POST /stores` | user | **Create store** from the wizard. Body = `WizardData` minus password: `{ identity, domain, design, settings, productCount, catalogSeed?: { type, language, seed }, initialProducts?[] }`. Creates the store (`status: provisioning`), the `OWNER` membership for the caller, the design `v1` (published), the seeded catalog, and **starts the provisioning job**. `Idempotency-Key` supported. → `202 { store, jobId }` — **exists** (phase 5: answers `202 { store:{id,slug,status:"provisioning"}, jobId }` and runs the provisioning job; optional `admin { email, fullName, passwordMode: generate|own, password? }`; demo header `X-Provisioning-Mode: instant` skips the job when demo features are on; `Idempotent-Replayed` header on replay; 5 creations/hour/user) |
| F-02 | `GET /stores` | user | The caller's stores: `[ { id, slug, status, identity{name,businessType,language,currency}, domain{name,dnsStatus,sslStatus}, createdAt, counts{products,orders}, uniquenessScore, thumbnail?, role } ]`. Filters: `status`, `q`, pagination — **exists** |
| F-03 | `GET /stores/{storeId}` | member:SUPPORT+ | Full store (identity, domain, design **published**, settings). Never includes secrets — **exists** (design = published version; send `If-Match` with the `ETag` on PATCH) |
| F-04 | `PATCH /stores/{storeId}` | member:MANAGER+ | Partial update of `identity` (name, slogan, description, logo, contact, socials). Validation: `slogan ≤ 80`, valid email/phone. Name change regenerates the generated monogram logo if `logoMode` is generated — **exists** |
| F-05 | `PATCH /stores/{storeId}/locale` | member:OWNER | `{ language?, currency?, country? }`. `currency` change blocked with `409 CURRENCY_LOCKED` once an order exists — **exists** |
| F-06 | `POST /stores/{storeId}/duplicate` | member:OWNER | `{ mode: "design" }` → new **draft** (wizard draft) populated with this store's design (FE: "Duplicate design"). `mode: "store"` clones catalog too (new store, new domain required) |
| F-07 | `DELETE /stores/{storeId}` | member:OWNER | Body `{ confirmName, password }`. Soft delete → `status: deleted`, hard delete after 30 days. FE: Settings → Danger zone "Delete store" and the My stores delete dialog — **exists** (wrong password answers `403 BAD_CREDENTIALS`, name mismatch `422`) |
| F-08 | `POST /stores/{storeId}/restore` | member:OWNER | Within the 30-day window |
| F-09 | `GET /stores/slug-available?slug=` | user | `{ available, suggestions[] }` — **exists** |
| F-10 | `GET /stores/{storeId}/summary` | member:SUPPORT+ | Card data for My stores: counts, revenue 30 d, last order, health (`ok|warning`) — **exists** |
| F-11 | `POST /stores/compare` | user | `{ storeIds: [a,b] }` → both designs side by side plus per-factor differences and a combined similarity score (FE compare mode) |
| F-12 | `GET /stores/{storeId}/thumbnail` | member:SUPPORT+ | PNG/WebP snapshot of the home page (headless render, cached; used instead of the scaled inert DOM thumbnail when the list is large) |
| F-13 | `POST /stores/{storeId}/suspend` · `POST …/unsuspend` | admin | Platform-level suspension (storefront returns 503 page) |

### G. Provisioning

The 12 simulated steps in `platform/pipeline.ts` become a real job. Step ids: `validate`, `workspace`, `design`, `pages`, `catalog`, `admin-ui`, `account`, `dns`, `tls`, `redirects`, `health`, `live`.

| ID | Method & path | Auth | Purpose |
| --- | --- | --- | --- |
| G-01 | `GET /stores/{storeId}/provisioning` | member:OWNER | Current job: `{ jobId, state, steps[{id,label,state,detail}], logTail[], blueprint{pages,sections,productCount,paletteSwatches}, delayNotice? }` |
| G-02 | `GET /stores/{storeId}/provisioning/stream` | member:OWNER | **SSE** (`text/event-stream`): events `step` (`{id,state,label}`), `log` (`{line, level, at}`), `sub` (sub-line under a step), `delay-notice`, `done`, `error`. Reconnect with `Last-Event-ID`. FE: the provisioning screen's step list and terminal-style log |
| G-03 | `POST /stores/{storeId}/provisioning/skip-wait` | member:OWNER | Skips the DNS/SSL waiting state (the "Skip wait (demo)" button). Only honoured when `app.env != prod` or `DEMO_MODE=true` |
| G-04 | `POST /stores/{storeId}/provisioning/retry` | member:OWNER | Retries from the failed step |
| G-05 | `POST /stores/{storeId}/provisioning/cancel` | member:OWNER | Cancels while `queued|running|waiting` |
| G-06 | `GET /jobs/{jobId}` | user (owner of job's store) | Generic job poll `{ id, type, state, steps[], result, error }` — fallback when SSE is unavailable |
| G-07 | `POST /stores/{storeId}/provisioning/options` | member:OWNER | `{ simulateDnsDelay: boolean }` (FE "Simulate a DNS delay" checkbox; demo only) |

On `done` the API sets `stores.status = live`, `domain.dnsStatus = verified`, `domain.sslStatus = issued`, issues the one-time credentials reveal (section I) and emits `store.live`.

### H. Domains, DNS and SSL

FE: wizard Domain step (validator + registrar help + DNS records table), Admin → Domain page, success screen "Domain status".

| ID | Method & path | Auth | Purpose |
| --- | --- | --- | --- |
| H-01 | `POST /domains/validate` | user | `{ domain }` → `{ valid, normalized, message, kind: "tn|com|…" }`. Same rules as `validateDomain` (no IPs, no platform subdomains, FQDN regex, `.tn` hint) — **exists** |
| H-02 | `POST /domains/availability` | user | `{ domain }` → `{ available, price?, currency?, suggestions[] }` (only for `mode: bought-through-platform`; simulated or registrar API) |
| H-03 | `POST /stores/{storeId}/domain/purchase` | member:OWNER | Domain purchase through the platform. **Simulated payment**: returns `402`/`paymentRequired` unless a payment provider is configured; in demo mode records a fake order. FE: the "Demo payment" dialog in `steps.tsx` |
| H-04 | `GET /stores/{storeId}/domain` | member:SUPPORT+ | `{ name, mode, registrar, dnsStatus, sslStatus, records[{type,host,value,ttl,status}], verifiedAt, sslIssuedAt, redirects{wwwToApex, httpToHttps} }` |
| H-05 | `PUT /stores/{storeId}/domain` | member:OWNER | Change/connect a domain `{ name, mode, registrar }` → resets `dnsStatus: pending`, `sslStatus: pending`, starts `dns-verify` job. `409 DOMAIN_TAKEN` |
| H-06 | `GET /stores/{storeId}/domain/records` | member:MANAGER+ | The two DNS records the owner must add: `A @` and `A www`, both the server's address (`SERVER_IP`; a placeholder until it is set). `GET /domains/dns-records` (user) returns the same two before a store exists, with `configured` |
| H-07 | `POST /stores/{storeId}/domain/verify` | member:OWNER | Trigger a DNS check now → `202 { jobId }` or `200 { dnsStatus }`. States: `pending → propagating → verified` |
| H-08 | `POST /stores/{storeId}/domain/ssl` | member:OWNER | Request certificate (ACME). Allowed only after DNS verified. → job; `sslStatus: pending → issued` |
| H-09 | `DELETE /stores/{storeId}/domain` | member:OWNER | Detach custom domain; store falls back to the platform URL |
| H-10 | `PATCH /stores/{storeId}/domain/redirects` | member:OWNER | `{ wwwToApex, httpToHttps }`. Stored only: on the production server Caddy always redirects both |
| H-11 | `GET /stores/{storeId}/domain/health` | member:MANAGER+ | `{ dns: ok, tls: { valid, expiresAt, issuer }, http: { status, ms } }` (the "health" provisioning step, re-runnable from the Domain page) |
| H-12 | `GET /public/domains/allowed?domain=` | Caddy only | `200` when a certificate may be ordered for the host (domain or `www.` of a store), else `404`. Not reachable from outside |

> **Client domains (exists):** with `SERVER_IP` set, DNS and certificates are real. A sweep checks unconnected domains every two minutes, so a store goes live before its DNS is ready and connects by itself. H-04 adds `live`, `detail` and `checkedAt`. Without `SERVER_IP`, dev and demo keep the simulation. Install guide: `backend/deploy/README.md`.

### I. Success screen, credentials and export

FE: `/create/done/:id` — live frames, QR code, credentials shown **once** ("I saved it"), "Send credentials by email" modal, ZIP download (`ExportModal`).

| ID | Method & path | Auth | Purpose |
| --- | --- | --- | --- |
| I-01 | `GET /stores/{storeId}/success` | member:OWNER | Everything the screen needs: `{ storeUrl, adminUrl, qr: { svg | pngUrl }, domain{…}, nextSteps[], credentials: { available: boolean, email } }` |
| I-02 | `POST /stores/{storeId}/credentials/reveal` | member:OWNER | **One time only.** Returns `{ email, temporaryPassword }` if the owner chose "generate for me" and has not revealed it yet; afterwards `410 ALREADY_REVEALED`. The plain password is never stored after this call (frontend's `clearInitialPassword`). Not needed when the owner signs in with the platform account |
| I-03 | `POST /stores/{storeId}/credentials/acknowledge` | member:OWNER | "I saved it" — marks `credentialsRevealedAt` |
| I-04 | `POST /stores/{storeId}/credentials/email` | member:OWNER | Send the access e-mail to the owner (link to admin, **not** the password, unless a temp password exists). Rate limit 3/hour. FE: "Send credentials by email" |
| I-05 | `GET /stores/{storeId}/export/config` | member:MANAGER+ | `store.config.json` — the sanitized store (`exportConfig`): identity, domain, design, catalog, settings; **no** password hash, no plain password, no member data |
| I-06 | `POST /stores/{storeId}/export` | member:MANAGER+ | `{ includeAdmin: boolean, includeCredentials: boolean, includeOrders: boolean }` → `202 { exportId, jobId }`. Builds the ZIP |
| I-07 | `GET /stores/{storeId}/export/{exportId}` | member:MANAGER+ | `{ state, bytes, files[], downloadUrl, expiresAt }`; files listed as in the modal: `index.html`, `store.config.json`, `CNAME`, `_redirects`, `vercel.json`, `robots.txt`, `sitemap.xml`, `DNS-SETUP.md`, `README.md`, `assets/…`, optional `ADMIN-CREDENTIALS.txt` |
| I-08 | `GET /stores/{storeId}/export/{exportId}/download` | member:MANAGER+ | `application/zip`, `Content-Disposition: attachment; filename="roseparfum.com-site.zip"`. Signed, expiring |
| I-09 | `GET /stores/{storeId}/export/files/dns-setup` | member:MANAGER+ | `DNS-SETUP.md` alone |
| I-10 | `GET /stores/{storeId}/qr?format=svg\|png&size=` | public (store live) | QR code of the storefront URL |
| I-11 | `GET /stores/{storeId}/share-link` | member:MANAGER+ | Short link + `og:image` for sharing |

> Because the standalone site has no server, the exported ZIP keeps working offline from `store.config.json`. If the owner later wants the exported site to use the API, give the config an optional `"api": { "baseUrl": "https://api…", "storeKey": "roseparfum.com" }` block (see 7.6).

### J. Media

FE: logo upload (`processLogoFile` crops and compresses to a data URL), product image upload (`ArtDescriptor.src`), category art, hero art.

| ID | Method & path | Auth | Purpose |
| --- | --- | --- | --- |
| J-01 | `POST /media` | user (store-scoped via `storeId` field or header) | `multipart/form-data`: `file`, `kind`, `storeId?`, `alt?`, `cropSquare?`. Limits: 5 MB, `image/png|jpeg|webp|svg+xml|gif`; SVG sanitised (no scripts). Server re-encodes to WebP/PNG, strips EXIF, generates 3 sizes. → `{ id, url, width, height, bytes, mime, variants{sm,md,lg} }` |
| J-02 | `POST /media/presign` | user | `{ filename, mime, bytes, kind }` → `{ uploadUrl, assetId, headers }` for direct-to-S3/R2 uploads (large files) |
| J-03 | `POST /media/{assetId}/confirm` | user | Finalise a presigned upload |
| J-04 | `GET /stores/{storeId}/media` | member:MANAGER+ | Library: filter `kind`, `q`, pagination |
| J-05 | `GET /media/{assetId}` | public (if attached to a live store) | Asset metadata |
| J-06 | `PATCH /media/{assetId}` | member:MANAGER+ | `{ alt }` |
| J-07 | `DELETE /media/{assetId}` | member:MANAGER+ | `409 ASSET_IN_USE` if referenced (unless `?force=true`) |
| J-08 | `POST /media/from-url` | member:MANAGER+ | `{ url }` — import a remote image (allow-list of hosts; used to ingest the real product photos instead of hot-linking `cdn.dummyjson.com` / `covers.openlibrary.org` / `upload.wikimedia.org`). SSRF-guarded |

### K. Store admin: overview and analytics

FE: `Overview.tsx` — KPIs (Revenue, Orders, Avg. order value, Visitors (simulated), Conversion), 7/30/90-day toggle, Revenue line chart, Orders-per-day bars, top products, low stock, pending orders. Path prefix `/stores/{storeId}`.

| ID | Method & path | Auth | Purpose |
| --- | --- | --- | --- |
| K-01 | `GET /analytics/overview?range=7d\|30d\|90d&from=&to=` | member:SUPPORT+ | `{ range, kpis: { revenue, orders, aov, visitors, conversion, prev: { revenue, orders, aov, visitors, conversion } }, deltas{…%} }` — each KPI also returns the previous-period value for the "↗ 16% vs previous 30 days" chip |
| K-02 | `GET /analytics/revenue-series?range=&interval=day` | member:SUPPORT+ | `[ { date, revenue } ]` zero-filled |
| K-03 | `GET /analytics/orders-series?range=&interval=day` | member:SUPPORT+ | `[ { date, orders } ]` |
| K-04 | `GET /analytics/top-products?range=&limit=5&by=revenue\|units` | member:SUPPORT+ | `[ { productId, title, image, units, revenue } ]` |
| K-05 | `GET /analytics/low-stock?threshold=5` | member:SUPPORT+ | Products at/below threshold |
| K-06 | `GET /analytics/pending-orders?limit=5` | member:SUPPORT+ | Newest `pending` orders |
| K-07 | `GET /analytics/traffic?range=` | member:SUPPORT+ | Visitors, sessions, top pages, top referrers, device split (real when T-60 events are collected; otherwise "simulated") |
| K-08 | `GET /analytics/conversion-funnel?range=` | member:SUPPORT+ | `visits → product views → add to cart → checkout → purchase` |
| K-09 | `GET /analytics/sales-by-category?range=` | member:SUPPORT+ | |
| K-10 | `GET /analytics/customers?range=` | member:SUPPORT+ | New vs returning, LTV |
| K-11 | `GET /analytics/export?report=orders\|products\|customers&range=&format=csv` | member:MANAGER+ | CSV download |

Convenience: **K-00 `GET /stores/{storeId}/dashboard?range=30d`** returns K-01 … K-06 in one response (the Overview page makes all of them on mount; one round-trip avoids the skeleton flicker).

### L. Store admin: orders

FE: `Orders.tsx` — filters (status, payment, date, search), sort, pagination, bulk actions, CSV export, detail drawer with timeline, status buttons, tracking number, internal note, new-order bell.

| ID | Method & path | Auth | Purpose |
| --- | --- | --- | --- |
| L-01 | `GET /orders` | member:SUPPORT+ | List. Filters: `status` (csv), `paymentStatus`, `from`, `to`, `minTotal`, `maxTotal`, `customerId`, `q` (number, name, email), `sort` (`-createdAt` default, `total`, `number`), pagination. Returns `{ items, page, …, facets{ status:{pending:4,…} } }` (counts for the filter chips) — **exists** |
| L-02 | `GET /orders/{orderId}` | member:SUPPORT+ | Full order (accepts id or `number` like `1081`) incl. `timeline` and customer summary — **exists** |
| L-03 | `POST /orders` | member:MANAGER+ | Manual order (phone/walk-in). Same body as T-30 plus `source: "admin"` — **exists** |
| L-04 | `PATCH /orders/{orderId}/status` | member:SUPPORT+ | `{ status, note? }`. Allowed transitions: `pending→confirmed|cancelled`, `confirmed→shipped|cancelled`, `shipped→delivered`, `delivered→(none)`; others `422 INVALID_TRANSITION`. Appends to `timeline`, may restock on `cancelled`, e-mails customer (if enabled) — **exists** |
| L-05 | `PATCH /orders/{orderId}` | member:SUPPORT+ | `{ trackingNumber?, carrier?, internalNote?, paymentStatus? }` — **exists** |
| L-06 | `POST /orders/{orderId}/notes` | member:SUPPORT+ | Append an internal note (timeline entry) — **exists** |
| L-07 | `POST /orders/{orderId}/refund` | member:MANAGER+ | `{ amount?, reason, restock }` → `paymentStatus: refunded` (simulated gateway) — **exists** |
| L-08 | `POST /orders/{orderId}/resend-confirmation` | member:SUPPORT+ | Re-send customer e-mail — **exists** |
| L-09 | `POST /orders/bulk` | member:MANAGER+ | `{ ids[], action: "confirm\|ship\|deliver\|cancel\|delete\|export", payload? }` → `{ succeeded[], failed[{id,code}] }` — **exists** |
| L-10 | `GET /orders/export?…filters&format=csv` | member:MANAGER+ | CSV (the admin's "Export CSV") — **exists** |
| L-11 | `GET /orders/{orderId}/invoice?format=pdf` | member:SUPPORT+ | PDF invoice/packing slip — **exists** |
| L-12 | `GET /orders/stats` | member:SUPPORT+ | `{ byStatus{}, pending, unreadNew }` for sidebar badge (the count on "Orders") — **exists** |
| L-13 | `DELETE /orders/{orderId}` | member:OWNER | Only for `cancelled` test orders — **exists** |

### M. Store admin: products

FE: `Products.tsx` — table, filters, drawer with zod validation (title, slug, description, price, compare-at, stock, SKU, category, status, tags, variants, SEO title/description, images with upload), duplicate, bulk actions, CSV, low-stock.

| ID | Method & path | Auth | Purpose |
| --- | --- | --- | --- |
| M-01 | `GET /products` | member:SUPPORT+ | Filters: `status`, `categoryId`, `q` (title, sku, tag), `stock=out\|low\|in`, `minPrice`, `maxPrice`, `tag`, sort (`title`, `price`, `stock`, `-createdAt`), pagination |
| M-02 | `GET /products/{productId}` | member:SUPPORT+ | By id or slug |
| M-03 | `POST /products` | member:MANAGER+ | Create. Validation: `title 2-120`, `slug` unique (auto from title if omitted), `price ≥ 0`, `compareAtPrice > price` or null, `stock ≥ 0` integer, `sku` unique, `categoryId` exists, ≤ 10 images, ≤ 3 variant groups, each ≤ 20 options. `409 SLUG_TAKEN`, `409 SKU_TAKEN` |
| M-04 | `PUT /products/{productId}` | member:MANAGER+ | Full replace (supports `If-Match`) |
| M-05 | `PATCH /products/{productId}` | member:MANAGER+ | Partial update (inline edits: price, stock, status) |
| M-06 | `DELETE /products/{productId}` | member:MANAGER+ | Soft delete (orders keep their line snapshot). `?hard=true` only if never ordered |
| M-07 | `POST /products/{productId}/duplicate` | member:MANAGER+ | Copy as `draft`, new slug/sku (`-copy`, `-copy-2`) |
| M-08 | `PATCH /products/{productId}/stock` | member:SUPPORT+ | `{ delta }` or `{ set }` with reason → stock movement log |
| M-09 | `POST /products/bulk` | member:MANAGER+ | `{ ids[], action: "publish\|unpublish\|delete\|set-category\|add-tag\|remove-tag\|price-adjust\|set-stock", payload }` |
| M-10 | `GET /products/export?…&format=csv` | member:MANAGER+ | CSV |
| M-11 | `POST /products/import` | member:MANAGER+ | `multipart` CSV → `202 { jobId }`; dry-run with `?dryRun=true` returns row errors |
| M-12 | `PUT /products/{productId}/images` | member:MANAGER+ | `[{ assetId, alt, position }]` reorder/replace the gallery |
| M-13 | `GET /products/{productId}/stock-history` | member:SUPPORT+ | Movements |
| M-14 | `GET /products/slug-available?slug=&excludeId=` | member:MANAGER+ | Live uniqueness check while typing |
| M-15 | `GET /products/sku-available?sku=&excludeId=` | member:MANAGER+ | |
| M-16 | `GET /products/tags` | member:SUPPORT+ | Distinct tags for autocomplete |

### N. Store admin: categories

FE: `Catalog.tsx` Categories tab (create/edit, reorder with arrows, delete).

| ID | Method & path | Auth | Purpose |
| --- | --- | --- | --- |
| N-01 | `GET /categories` | member:SUPPORT+ | With `productCount` each, ordered by `position` |
| N-02 | `GET /categories/{categoryId}` | member:SUPPORT+ | |
| N-03 | `POST /categories` | member:MANAGER+ | `{ name, slug?, description, imageAssetId?, visible }` |
| N-04 | `PUT /categories/{categoryId}` | member:MANAGER+ | |
| N-05 | `PATCH /categories/order` | member:MANAGER+ | `{ ids: [ordered list] }` (the reorder arrows) |
| N-06 | `DELETE /categories/{categoryId}` | member:MANAGER+ | `409 CATEGORY_NOT_EMPTY` unless `?moveTo={otherCategoryId}` |

### O. Store admin: customers

FE: `Catalog.tsx` Customers tab (list, detail drawer with orders, lifetime value).

| ID | Method & path | Auth | Purpose |
| --- | --- | --- | --- |
| O-01 | `GET /customers` | member:SUPPORT+ | `q` (name/email/phone), `sort` (`-totalSpent`, `-createdAt`, `-ordersCount`), `tag`, `marketing=true`, pagination |
| O-02 | `GET /customers/{customerId}` | member:SUPPORT+ | Profile + aggregates (`ordersCount`, `totalSpent`, `aov`, `lastOrderAt`) |
| O-03 | `GET /customers/{customerId}/orders` | member:SUPPORT+ | Their orders |
| O-04 | `PATCH /customers/{customerId}` | member:MANAGER+ | `{ name?, phone?, address?, tags?, notes?, marketingOptIn? }` |
| O-05 | `POST /customers` | member:MANAGER+ | Manual customer |
| O-06 | `DELETE /customers/{customerId}` | member:OWNER | GDPR erase: anonymises PII, keeps order totals |
| O-07 | `GET /customers/export?format=csv` | member:MANAGER+ | |
| O-08 | `POST /customers/{customerId}/email` | member:MANAGER+ | `{ subject, body }` — simulated send (queued mail, logged) |

### P. Store admin: discounts

FE: `Catalog.tsx` Discounts tab — code, type (`percentage|fixed|shipping`), value, minimum, expiry, usage limit (**0 = unlimited**), used, active.

| ID | Method & path | Auth | Purpose |
| --- | --- | --- | --- |
| P-01 | `GET /discounts` | member:SUPPORT+ | Filters `active`, `expired`, `q` |
| P-02 | `GET /discounts/{discountId}` | member:SUPPORT+ | |
| P-03 | `POST /discounts` | member:MANAGER+ | `code` `^[A-Z0-9_-]{3,24}$` (uppercased), `type`, `value` (percentage 1-100; fixed > 0; shipping ignores value), `minimum ≥ 0`, `expiresAt` future or null, `usageLimit ≥ 0`. `409 CODE_TAKEN` |
| P-04 | `PUT /discounts/{discountId}` | member:MANAGER+ | |
| P-05 | `PATCH /discounts/{discountId}/active` | member:MANAGER+ | `{ active }` toggle |
| P-06 | `DELETE /discounts/{discountId}` | member:MANAGER+ | |
| P-07 | `GET /discounts/{discountId}/usage` | member:SUPPORT+ | Orders that used the code |

### Q. Store admin: appearance (design, publish, history)

FE: `Appearance.tsx` — reuses the wizard design panels, live preview, undo/redo (client-side), **Publish**, **version history with restore**, **Discard**. Backed by `store_designs` (4.3).

| ID | Method & path | Auth | Purpose |
| --- | --- | --- | --- |
| Q-01 | `GET /design` | member:SUPPORT+ | `{ published: { version, config, publishedAt }, draft: { version, config, updatedAt } \| null }` |
| Q-02 | `PUT /design/draft` | member:MANAGER+ | Autosave the editor state (full `DesignConfig`). Validated like E-05. `204` + `ETag`. Debounced client-side (≥ 800 ms) |
| Q-03 | `DELETE /design/draft` | member:MANAGER+ | **Discard** unpublished changes |
| Q-04 | `POST /design/publish` | member:MANAGER+ | `{ note? }` → promotes draft to `published`, archives the previous, bumps `store.publishedDesignVersion`, busts CDN cache, recomputes `uniquenessScore`. `422 CONTRAST_FAILED` if palette fails AA (override `force=true` for OWNER) |
| Q-05 | `GET /design/history` | member:SUPPORT+ | `[ { version, state, publishedAt, publishedBy, note, uniquenessScore, thumbnail } ]` (frontend keeps the last ~20) |
| Q-06 | `GET /design/history/{version}` | member:SUPPORT+ | Full config of a version |
| Q-07 | `POST /design/history/{version}/restore` | member:MANAGER+ | Copies the version into the draft (and `?publish=true` to publish immediately) |
| Q-08 | `POST /design/history/{version}/preview-token` | member:MANAGER+ | See E-07 |
| Q-09 | `PATCH /design/content` | member:MANAGER+ | Hero/announcement text only (`heroTitle`, `heroSubtitle`, `heroCta`, `announcement`) — publishes immediately (fast path for copy edits) |
| Q-10 | `PUT /design/sections` | member:MANAGER+ | Section order/enabled/variant list (the 13 section ids) |
| Q-11 | `PATCH /design/theme-mode` | member:MANAGER+ | `{ darkMode: "light\|dark\|both" }` |
| Q-12 | `GET /design/uniqueness` | member:SUPPORT+ | Score of the published design vs the owner's other stores and the platform |

### R. Store admin: settings, team and security

FE: `Settings.tsx` (details, shipping/tax/payments, pages/legal, footer, socials, team, 2FA, change password, delete store).

| ID | Method & path | Auth | Purpose |
| --- | --- | --- | --- |
| R-01 | `GET /settings` | member:SUPPORT+ | The `settings` object + `identity` contact fields |
| R-02 | `PATCH /settings/general` | member:MANAGER+ | `{ notificationEmail, footerText, socials }` |
| R-03 | `PATCH /settings/commerce` | member:MANAGER+ | `{ taxRate (0-100), shippingFlatRate ≥ 0, freeShippingOver ≥ 0, pickupEnabled, checkoutStyle, paymentMethods[] }`. Takes effect for new carts; existing orders keep their snapshot |
| R-04 | `GET /settings/pages` | member:SUPPORT+ | The static pages list with content per page |
| R-05 | `PUT /settings/pages/{pageId}` | member:MANAGER+ | `pageId ∈ about, contact, shipping, returns, privacy, terms, faq`. Body `{ title?, content (sanitised Markdown/HTML), visible }` |
| R-06 | `PUT /settings/pages` | member:MANAGER+ | Enable/disable and order the footer pages |
| R-10 | `GET /team` | member:MANAGER+ | `[ { id, name, email, role, status, lastActiveAt } ]` |
| R-11 | `POST /team/invitations` | member:OWNER | `{ email, role: MANAGER\|SUPPORT }` → e-mail invite (7-day token). FE: "Add member" |
| R-12 | `PATCH /team/{memberId}` | member:OWNER | `{ role }` — cannot demote the last OWNER |
| R-13 | `DELETE /team/{memberId}` | member:OWNER | Remove / revoke invitation |
| R-14 | `POST /team/{memberId}/resend-invitation` | member:OWNER | |
| R-20 | `GET /security` | member:OWNER | `{ twoFactorRequired, ownerTwoFactorEnabled, sessions[] }` |
| R-21 | `PATCH /security/two-factor-required` | member:OWNER | Require 2FA for all members (the Settings toggle) |
| R-22 | `POST /security/change-password` | user | Alias of A-08, kept so the admin Settings page has a store-scoped URL |
| R-30 | `GET /integrations` | member:MANAGER+ | Webhooks / future payment & shipping providers |
| R-31 | `POST /integrations/webhooks` | member:OWNER | `{ url, events[] }` (signature secret returned once) |
| R-32 | `DELETE /integrations/webhooks/{id}` | member:OWNER | |
| R-40 | `GET /taxes` · `PUT /taxes` | member:MANAGER+ | Optional per-country tax overrides (extends flat `taxRate`) |
| R-41 | `GET /shipping-zones` · `POST` · `PUT /{id}` · `DELETE /{id}` | member:MANAGER+ | Optional per-country/zone rates (extends flat `shippingFlatRate`, `freeShippingOver`) |

### S. Store admin: notifications, command palette, audit

FE: bell with a red dot, **Ctrl+K** palette ("Search or jump to…" over orders, products, customers, pages).

| ID | Method & path | Auth | Purpose |
| --- | --- | --- | --- |
| S-01 | `GET /notifications?unread=true` | member:SUPPORT+ | Bell list (new order, low stock, domain verified, SSL issued, team joined) |
| S-02 | `POST /notifications/{id}/read` | member:SUPPORT+ | |
| S-03 | `POST /notifications/read-all` | member:SUPPORT+ | |
| S-04 | `GET /notifications/stream` | member:SUPPORT+ | SSE for live "new order" toasts |
| S-05 | `GET /search?q=&types=orders,products,customers,pages&limit=5` | member:SUPPORT+ | Command-palette backend: grouped results `{ orders[], products[], customers[], pages[], actions[] }` |
| S-06 | `GET /audit-log` | member:OWNER | Filter `actor`, `action`, `from`, `to`, `targetType` |
| S-07 | `GET /activity` | member:SUPPORT+ | Human-readable recent activity feed for the Overview |

### T. Public storefront (shopper-facing)

Prefix `/public/stores/{storeKey}`. Used by the generated storefront and by the exported standalone site when configured with an API. All GET responses are cacheable (`ETag`, `Cache-Control: public, max-age=60, stale-while-revalidate=300`); store must be `live` (otherwise `404`/`503`).

#### T.1 Store, design, content

| ID | Method & path | Purpose |
| --- | --- | --- |
| T-01 | `GET /config` | **Bootstrap** the storefront in one call: `{ id, slug, identity{name, slogan, description, logoUrl, language, currency, country, socials, email, phone}, design(published DesignConfig), settings{ taxRate, shippingFlatRate, freeShippingOver, pickupEnabled, paymentMethods, checkoutStyle, footerText, pages[] }, domain{name}, nav{categories[{name,slug}]}, version }`. Replaces `Store` as consumed by `Storefront.tsx` — **exists** |
| T-02 | `GET /design` | Published design only (small refresh) — **exists** |
| T-03 | `GET /pages/{pageId}` | Static page (`about`, `contact`, `shipping`, `returns`, `privacy`, `terms`, `faq`) — **exists** |
| T-04 | `GET /strings?lang=` | Optional storefront UI strings override (the EN/FR/AR dictionaries from `storefront/strings`) |
| T-05 | `GET /sitemap.xml` · `GET /robots.txt` | Generated from categories/products/pages |
| T-06 | `GET /manifest.webmanifest` | PWA manifest from identity + palette |
| T-07 | `GET /home` | Server-composed home data: featured products, new arrivals, best sellers, category tiles with counts, testimonials, instagram tiles (one call for the home page) — **exists** |

#### T.2 Catalogue

| ID | Method & path | Purpose |
| --- | --- | --- |
| T-10 | `GET /categories` | `[ { id, slug, name, description, image, productCount } ]` — **exists** |
| T-11 | `GET /categories/{slug}` | One category — **exists** |
| T-12 | `GET /products` | Collection page. Filters: `category` (slug, csv), `q`, `minPrice`, `maxPrice`, `tag`, `option[color]=…`, `inStock=true`, `onSale=true`, `rating≥`; `sort` = `featured\|low\|high\|new\|rated` (the five sort options in the UI); `page`, `pageSize` (default 24, max 60). Response adds **facets**: `{ categories[{slug,count}], priceRange{min,max}, options{name:[values]}, tags[] }` (powers the filter sidebar/drawer) — **exists** (the storefront currently loads the whole catalogue through this endpoint and filters in the browser; the server-side filters/facets are tested and ready) |
| T-13 | `GET /products/{slug}` | Product detail: gallery, variants, stock state (`in-stock|low|out`), rating summary, SEO fields, `breadcrumbs`, JSON-LD — **exists** |
| T-14 | `GET /products/{slug}/related?limit=4` | Related products (same category/tags) — **exists** |
| T-15 | `GET /products/recently-viewed?ids=a,b,c` | Hydrate the "recently viewed" strip (ids kept in localStorage) — **exists** |
| T-16 | `GET /search?q=&limit=6` | Search overlay suggestions: `{ products[], categories[], pages[] }` (the instant results in `SearchOverlay`) — **exists** |
| T-17 | `GET /search/results?q=&…` | Full search results page (same filters/sort as T-12) — **exists** |
| T-18 | `GET /products/batch?ids=` | Hydrate cart/wishlist lines for ids in localStorage (max 50) — **exists** |
| T-19 | `GET /products/{slug}/availability?selections[size]=M` | Stock for a variant selection — **exists** |

#### T.3 Cart, wishlist, pricing

The frontend keeps the cart in localStorage (`carts[storeId]`). Server carts are optional but needed for abandoned-cart features and cross-device carts. The **pricing endpoint is the only required one** — it replaces `calculateCart`.

| ID | Method & path | Purpose |
| --- | --- | --- |
| T-20 | `POST /cart/price` | **Stateless totals.** `{ lines:[{productId, quantity, selections}], couponCode?, delivery?: "standard\|pickup", country? }` → `{ lines[{productId,title,price,quantity,lineTotal,available,maxQuantity,warnings[]}], subtotal, discount, shipping, tax, total, freeShippingRemaining, coupon{code,type,applied,reason?}, currency }`. Mirrors `calculateCart` exactly (coupon active, `subtotal ≥ minimum`, `usageLimit 0 = unlimited`, not expired; shipping free ≥ `freeShippingOver` or shipping-type coupon; tax on `subtotal − discount`) — **exists** |
| T-21 | `POST /cart` | Create a server cart → `{ cartId, token }` (anonymous; token in `X-Cart-Token`) |
| T-22 | `GET /cart` | Current cart (priced) |
| T-23 | `PUT /cart/lines` | Replace all lines |
| T-24 | `POST /cart/lines` | Add line `{ productId, quantity, selections }` — merges identical product+selections |
| T-25 | `PATCH /cart/lines/{lineId}` | `{ quantity }` (0 removes) |
| T-26 | `DELETE /cart/lines/{lineId}` | |
| T-27 | `DELETE /cart` | Clear |
| T-28 | `POST /cart/merge` | After login: merge anonymous cart into the shopper's |
| T-29 | `POST /coupons/validate` | `{ code, subtotal, lines? }` → `{ valid, type, value, discount, message }`; `422 COUPON_*` codes (`NOT_FOUND`, `INACTIVE`, `EXPIRED`, `MIN_NOT_MET`, `LIMIT_REACHED`) — the cart/checkout "Apply" button — **exists** |
| T-40 | `GET /wishlist` | shopper or `X-Wishlist-Token` session; returns product summaries |
| T-41 | `PUT /wishlist/{productId}` | Add (idempotent) |
| T-42 | `DELETE /wishlist/{productId}` | Remove (the heart toggle) |
| T-43 | `POST /wishlist/merge` | Merge local wishlist after login |

#### T.4 Checkout and orders

FE: `CheckoutPage` (one-page or three-step per `settings.checkoutStyle`), `placeOrder`, `OrderPage` (confirmation), account order list.

| ID | Method & path | Purpose |
| --- | --- | --- |
| T-30 | `POST /orders` | **Place order.** `Idempotency-Key` required. Body (matches `PlaceOrderInput`): `{ name, email, phone, address, city, postalCode, country?, payment: "Card\|Cash on delivery\|…", delivery: "standard\|pickup", couponCode?, lines:[{productId, quantity, selections}], notes?, marketingOptIn?, acceptTerms: true }`. Server **re-prices** (never trusts client totals), checks stock atomically (decrement with `findAndModify`), upserts the customer by email, increments `used` on the coupon, allocates the next number (`#1049…` — the frontend's `1049 + orders.length` becomes a per-store atomic counter), emits `order.created` + notification + e-mails. → `201 { orderId, number, status, total, currency, trackingUrl, payment: { method, status, next? } }`. Errors: `422 OUT_OF_STOCK` `{ productId, available }`, `422 COUPON_*`, `422 PRICE_CHANGED`, `422 PICKUP_DISABLED`, `422 PAYMENT_METHOD_DISABLED` — **exists** (rate limit 10 per 10 min per IP + store; `Idempotent-Replayed: true` on a replay; a different body is `422 IDEMPOTENCY_KEY_REUSED`; card payments are simulated `paid`, cash on delivery becomes `paid` when delivered; `expectedTotal` optional) |
| T-31 | `GET /orders/{number}?email=` | Guest order lookup/confirmation (needs `number` + matching `email`, or a signed `token` from the confirmation e-mail). Never returns internal notes — **exists** (the e-mail must match the order, otherwise `404`; staff notes are never returned) |
| T-32 | `GET /orders/lookup?token=` | Magic-link variant |
| T-33 | `POST /orders/{number}/cancel` | Customer cancellation while `pending` (guest token or shopper) — **exists** |
| T-34 | `POST /payments/intent` | Payment gateway hook-up (Stripe/Konnect/Paymee…): `{ orderId }` → `{ clientSecret | redirectUrl }`. In demo mode returns `{ simulated: true }` — **exists** (answers `404` unless `DEMO_MODE=true`) |
| T-35 | `POST /payments/simulate` | Demo-only: mark the order paid/failed (`{ orderId, outcome }`), gated by `DEMO_MODE` — **exists** (answers `404` unless `DEMO_MODE=true`) |
| T-36 | `GET /shipping/quote?country=&postalCode=&subtotal=` | Shipping options with price/ETA (flat rate today; zones later) — **exists** |
| T-37 | `GET /checkout/config` | Payment methods enabled, pickup enabled, checkout style, countries served, tax label — **exists** |

#### T.5 Engagement

| ID | Method & path | Purpose |
| --- | --- | --- |
| T-50 | `POST /newsletter` | `{ email, source: "footer\|section\|popup" }` — the `NewsletterForm` (currently only toasts "subscribed"). Double opt-in e-mail; `200` even if already subscribed |
| T-51 | `GET /newsletter/confirm?token=` · `GET /newsletter/unsubscribe?token=` | |
| T-52 | `POST /contact` | `{ name, email, message, honeypot }` → stored + e-mailed to `settings.notificationEmail`. Rate-limited 3/10 min/IP, honeypot and length checks |
| T-53 | `GET /products/{slug}/reviews?page=&sort=` | Approved reviews + rating histogram |
| T-54 | `POST /products/{slug}/reviews` | `{ name, rating 1-5, title, body }` (moderated; `verifiedPurchase` if shopper bought it) |
| T-55 | `POST /products/{slug}/stock-alerts` | `{ email }` — "Notify me when back in stock" |
| T-56 | `GET /testimonials` | Curated testimonials for the section (derived from top reviews) |
| T-57 | `POST /products/{slug}/share` · `GET /share/{code}` | Short link (delivered in Phase 6: stable code per product, resolves to `products/{slug}`) |

#### T.6 Analytics collection

| ID | Method & path | Purpose |
| --- | --- | --- |
| T-60 | `POST /events` | Batched beacon `{ sessionId, events:[{ type: "page_view\|product_view\|add_to_cart\|begin_checkout\|purchase\|search", path, productId?, value?, at }] }`. Returns `204`. No PII, no cookies required, honours DNT. Replaces the *simulated* Visitors/Conversion KPIs |

### U. Shopper accounts

FE: `AccountPage` in the storefront (today only `account: { name, email } | null` kept locally). Prefix `/public/stores/{storeKey}/account`. Separate JWT audience (`aud: shopper:{storeId}`) and separate refresh cookie `sf_refresh` scoped to `/api/v1/public/stores/{storeKey}/account`.

| ID | Method & path | Auth | Purpose |
| --- | --- | --- | --- |
| U-01 | `POST /account/register` | public | `{ name, email, password, phone?, marketingOptIn? }` → shopper + links existing `customers` row by email |
| U-02 | `POST /account/login` | public | `{ email, password }` → `{ accessToken, shopper }` + refresh cookie; same lockout/rate-limit policy as A-02 |
| U-03 | `POST /account/refresh` | cookie | |
| U-04 | `POST /account/logout` | shopper | |
| U-05 | `GET /account/me` | shopper | Profile |
| U-06 | `PATCH /account/me` | shopper | `{ name, phone, marketingOptIn }` |
| U-07 | `POST /account/forgot-password` · `POST /account/reset-password` | public | |
| U-08 | `POST /account/change-password` | shopper | |
| U-09 | `GET /account/orders` | shopper | Order history (paged) |
| U-10 | `GET /account/orders/{number}` | shopper | Detail |
| U-11 | `GET /account/addresses` · `POST` · `PUT /{id}` · `DELETE /{id}` · `PATCH /{id}/default` | shopper | Address book (pre-fills checkout) |
| U-12 | `DELETE /account/me` | shopper | Delete account (anonymise) |
| U-13 | `GET /account/export` | shopper | Personal data export |

### V. Platform super-admin

For the people running Storefront Studio itself. Auth: platform `ADMIN`. Every action is audit-logged.

| ID | Method & path | Purpose |
| --- | --- | --- |
| V-01 | `GET /admin/users` | Search/filter users, status, store counts |
| V-02 | `GET /admin/users/{id}` · `PATCH /admin/users/{id}` | Enable/disable, unlock, set role, force password reset |
| V-03 | `GET /admin/stores` | All stores with owner, status, domain, revenue, health |
| V-04 | `GET /admin/stores/{id}` | Full detail incl. jobs and errors |
| V-05 | `POST /admin/stores/{id}/suspend` · `POST …/unsuspend` | See F-13 |
| V-06 | `POST /admin/stores/{id}/impersonate` | Short-lived (15 min) token as the OWNER, banner flag, audit-logged |
| V-07 | `GET /admin/metrics` | Users, stores, GMV, signups/day, provisioning success rate, avg provisioning time |
| V-08 | `GET /admin/jobs` · `POST /admin/jobs/{id}/retry` | Operate the job queue |
| V-09 | `GET /admin/audit-log` | Global audit log |
| V-10 | `PUT /admin/reference/{kind}/{id}` · `POST` · `DELETE` | Manage palettes, font pairs, business types, registrars from an admin UI (backs section C) |
| V-11 | `GET /admin/domains` | All custom domains, DNS/SSL status, expiries |
| V-12 | `POST /admin/feature-flags/{key}` | `DEMO_MODE`, etc. |

### W. System, webhooks, events

| ID | Method & path | Auth | Purpose |
| --- | --- | --- | --- |
| W-01 | `GET /actuator/health` | public | **exists** (`show-details: never`) |
| W-02 | `GET /actuator/info` | public | **exists** |
| W-03 | `GET /actuator/**` | basic | **exists** (ACTUATOR user) |
| W-04 | `GET /swagger-ui.html`, `GET /api-docs` | public (disable in prod) | **exists** |
| W-05 | `GET /api/v1/version` | public | **exists**: `{ version, commit, builtAt, env }` |
| W-06 | `GET /api/v1/ping` | public | **exists**: cheap liveness for the frontend's "backend reachable" banner |
| W-10 | `POST /webhooks/payments/{provider}` | signature | Payment provider callbacks → `order.paid` |
| W-11 | `POST /webhooks/domains/{provider}` | signature | Registrar/DNS callbacks |
| W-12 | `POST /webhooks/mail/{provider}` | signature | Bounce / complaint handling |

**Outbound events** (delivered to `R-31` webhooks, used for e-mails/notifications, Redis stream internally): `store.created`, `store.live`, `store.suspended`, `store.deleted`, `design.published`, `domain.dns_verified`, `domain.ssl_issued`, `order.created`, `order.status_changed`, `order.paid`, `order.refunded`, `product.created|updated|deleted`, `product.low_stock`, `customer.created`, `newsletter.subscribed`, `review.created`, `export.ready`. Signed with `X-Signature: sha256=…`, retried with exponential back-off.

---

## 6. Frontend feature → endpoint map

Every user-visible behaviour in the current app and the call(s) that replace its localStorage logic.

### 6.1 Auth page (`/`) — replaces the old landing page

| UI | Endpoint(s) |
| --- | --- |
| Sign in form, "Fill demo credentials" (local mode only) | `A-02` (+ `A-17` if 2FA) |
| Sign up form | `A-01`, then `A-02` |
| Reload keeps session | `A-03` then `A-05` |
| Forgot password link (to add) | `A-06`, `A-07` |
| Sign out (My stores nav) | `A-04` |
| Redirect when signed in / when not | client-side, based on `A-05` |

### 6.2 Wizard (`/create`) — 11 steps

| Step / UI | Endpoint(s) |
| --- | --- |
| Resume / Save draft / Start over | `D-01`, `D-02`, `D-03` |
| Business type | `C-01` |
| Identity (name, slogan ≤ 80, description, language, currency, country, e-mail, phone, socials) | `C-07`, `C-08`; save with `D-02` |
| Logo (upload, generated monogram/wordmark) | `J-01` (upload), monogram stays client-side or `POST /design/logo` (optional) |
| Domain (validate, registrar help, DNS table, "buy through platform" demo payment) | `H-01`, `H-02`, `C-09`, `C-14`, `H-06` (preview records), `H-03` |
| Design steps (palette, typography, shape, layout, components, sections, content) | `C-02 … C-06`; `E-03` contrast |
| Surprise me (per step + global, seeded) | `E-01` |
| Uniqueness meter, "warn under 60" | `E-02` |
| Undo / redo | client-side (not an endpoint) |
| Extras (product count 0/8/16/24, pages, payments) | `C-10`, `C-11`, `C-12` |
| Admin step (email, name, password strength meter / generate) | `A-01` (register) or `A-02` (login) — the wizard no longer collects a store-specific password |
| Live preview | local render (or `E-07` preview token for server render) |
| Review → **Create my store** | `F-01` (then navigate to provisioning) |

### 6.3 Provisioning (`/create/provisioning/:id`)

| UI | Endpoint(s) |
| --- | --- |
| 12-step list + log + blueprint previews | `G-01`, `G-02` (SSE) |
| "Simulate a DNS delay" + "Skip wait (demo)" | `G-07`, `G-03` |
| Failure → retry | `G-04` |
| On completion navigate to success | `done` SSE event or `G-06` poll |

### 6.4 Success (`/create/done/:id`)

| UI | Endpoint(s) |
| --- | --- |
| Live storefront + admin frames | `T-01` (+ admin via platform JWT) |
| QR code | `I-10` / `I-01` |
| Credentials shown once, "I saved it" | `I-02`, `I-03` |
| Send credentials by email | `I-04` |
| Domain status / next steps | `H-04`, `H-07` |
| Download website (.zip) modal (Include admin, Include credentials) | `I-06 → I-07 → I-08` |

### 6.5 My stores (`/stores`)

| UI | Endpoint(s) |
| --- | --- |
| Store cards (thumbnail, status, counts, uniqueness) | `F-02`, `F-10`, `F-12` |
| Open store / Admin | route only |
| .zip | `I-06 … I-08` |
| Duplicate design | `F-06` then `D-01` |
| Delete (alert dialog) | `F-07` |
| Compare mode | `F-11`, `E-06` |
| New store | `D-03` (start clean) → wizard |

### 6.6 Storefront (`/site/:storeId/*`)

| UI | Endpoint(s) |
| --- | --- |
| Boot / theming / header / footer | `T-01`, `T-03` |
| Home sections (hero, categories, products, promo, story, testimonials, features, instagram, newsletter, faq) | `T-07`, `T-10`, `T-56` |
| Collection page (filters, sort, price slider, options chips, pagination/"load more") | `T-12`, `T-11` |
| Product page (gallery, variants, quantity, add to cart, related, recently viewed, reviews) | `T-13`, `T-14`, `T-15`, `T-19`, `T-53`, `T-54` |
| Quick view modal | `T-13` |
| Search overlay + results page | `T-16`, `T-17` |
| Wishlist (heart) | `T-40…T-43` (or localStorage) |
| Cart drawer/modal/page, free-shipping progress, coupon | `T-20`, `T-29` (and `T-21…T-28` for server carts) |
| Checkout (one-page / three-step), pickup option, payment methods | `T-37`, `T-36`, `T-20`, `T-30`, `T-34` |
| Order confirmation page | `T-31` |
| Account (login/register, orders, addresses) | `U-01 … U-13` |
| Newsletter forms (footer, section) | `T-50` |
| Contact page form | `T-52` |
| Static pages (about, shipping, returns, privacy, terms, faq) | `T-03` |
| Language / RTL / dark mode | from `T-01` (`identity.language`, `design.darkMode`) |
| Cookie banner / demo banner | client-only |
| Analytics beacon | `T-60` |

### 6.7 Admin (`/site/:storeId/admin/*`)

| Page / UI | Endpoint(s) |
| --- | --- |
| Login, "Forgot password?" | `A-02`, `A-17`, `A-06/A-07`; then `GET /stores/{id}` membership check |
| Demo access box (sample stores) | static; credentials are seeded accounts (see 7.7) |
| Sidebar, store name/logo, "View store" | `F-03` |
| Order badge count | `L-12` |
| Overview (KPIs, charts, top products, low stock, pending orders) | `K-00` (or `K-01…K-06`) |
| Notification bell | `S-01 … S-04` |
| Ctrl+K palette | `S-05` |
| Dark mode toggle | client-side preference (optionally `PATCH /account` `locale/theme`) |
| Orders | `L-01 … L-13` |
| Products | `M-01 … M-16`, `J-01` |
| Categories | `N-01 … N-06` |
| Customers | `O-01 … O-08` |
| Discounts | `P-01 … P-07` |
| Appearance (editor, preview, publish, history, restore, discard) | `Q-01 … Q-12`, `E-01…E-07` |
| Domain page | `H-04 … H-11` |
| Settings → details/shipping/tax/payments/pages/footer/socials | `R-01 … R-06` |
| Settings → team | `R-10 … R-14` |
| Settings → security (2FA, change password) | `A-14 … A-16`, `A-08`, `R-20/R-21` |
| Settings → delete store | `F-07` |

### 6.8 Standalone export (ZIP)

| Concern | Endpoint(s) |
| --- | --- |
| Download | `I-06 … I-08` |
| Sanitised config | `I-05` |
| Standalone site talking to the API (optional) | `T-*` with `X-Store-Domain` header (7.6) |

---

## 7. Wiring the frontend to the backend

### 7.1 What changes in the code base

| Today | After |
| --- | --- |
| `useStudioStore` (Zustand + `persist`, key `storefront-studio-state`) holds `stores`, `carts`, `wishlists`, `adminSessions`, `draft` | Keep Zustand **only** for UI state (carts/wishlists until server carts are on, wizard in-memory state, theme). Server data moves to **TanStack Query** (`@tanstack/react-query` is already installed and provided in `__root.tsx`) |
| `createStore/updateStore/addOrder/updateOrder/saveProduct/deleteProduct/saveDesign/saveDiscount` | Mutations in `src/api/*.ts` hooks: `useCreateStore`, `useUpdateOrderStatus`, `useSaveProduct`, … with cache invalidation |
| `lib/repositories/studio-repository.ts` (the existing seam) | Becomes the API client interface; swap the localStorage implementation for an HTTP one behind a flag `VITE_API_BASE_URL` |
| `seedDemoStores()` (8 sample stores) | Server seed script / migration creating a demo owner + 8 stores; the `Demo access` box keeps working because those accounts exist server-side |
| `adminSessions[storeId]` boolean | Real session: access token in memory + refresh cookie |
| `verifyPassword` / `hashPassword` (Web Crypto) | Removed from the browser; server hashes (BCrypt) |
| `initialPasswordPlain` in the store object | Removed. Use I-02 one-time reveal or account sign-in |
| `Date.now()` ids/numbers (`order-web-xxxx`, `#1049 + n`) | Server-generated |
| Storefront reads `Store` from the Zustand store | Reads `T-01` (+ queries); `SfProvider` receives the response |
| `pipeline.ts` timers | SSE `G-02` |
| `calculateCart` | Keep for instant UI, call `T-20` for authoritative totals before checkout |

### 7.2 API client (`src/api/client.ts`) responsibilities

1. Base URL from `import.meta.env.VITE_API_BASE_URL` (empty string when using the Netlify proxy).
2. `fetch` with `credentials: "include"` (refresh cookie).
3. Attach `Authorization: Bearer <accessToken>` from an in-memory variable (never `localStorage`).
4. On `401`: single-flight `POST /auth/refresh`, then retry once; on failure clear session and route to the admin login.
5. Unwrap `ApiResponse.data`; map RFC 7807 errors to `ApiError { status, code, detail, errors[] }`.
6. Add `Idempotency-Key` (uuid) on `T-30` and `F-01`.
7. Convert ISO timestamps to epoch ms where components still expect numbers (`createdAt`, `timeline[].at`, `expiresAt`).
8. Attach `X-Request-Id`.

### 7.3 Suggested query keys

```
["me"], ["stores"], ["store", id], ["store", id, "dashboard", range],
["orders", id, filters], ["order", id, orderId],
["products", id, filters], ["product", id, productId],
["categories", id], ["customers", id, filters], ["discounts", id],
["design", id], ["design-history", id], ["settings", id], ["team", id],
["public", storeKey, "config"], ["public", storeKey, "products", filters],
["public", storeKey, "product", slug], ["reference", kind]
```

Polling/streaming: orders list `refetchInterval: 30_000` (or SSE `S-04`), provisioning via SSE `G-02`.

### 7.4 Auth flow in the UI

1. App start → `POST /auth/refresh`. Success → `GET /auth/me`. Failure → anonymous.
2. Admin route `/site/:id/admin`: if not signed in show the existing `Login` component, calling `A-02`; handle `twoFactorRequired` (new code field → `A-17`); on success `GET /stores/{id}`; `403` shows "You don't have access to this store".
3. Sign out → `A-04`, clear query cache.
4. Wizard's Admin step: signed-in users skip it; anonymous users register (`A-01`) then login.

### 7.5 Environment / config

| Variable | Where | Notes |
| --- | --- | --- |
| `VITE_API_BASE_URL` | frontend | e.g. `http://localhost:8080` (dev), empty with Netlify proxy |
| `VITE_STUDIO_HOST` | frontend | the studio's own host; any other host shows the store connected to it. Unset = off |
| `SERVER_IP`, `EDGE_HOST` | backend `.env` | the address client domains point at; where the backend reaches Caddy |
| `ALLOWED_ORIGINS` | backend `.env` | add `http://localhost:8081` and the Netlify site origin if not proxying |
| `APP_ENV` | backend | `dev` makes the refresh cookie non-`Secure` for HTTP localhost |
| `DEMO_MODE` | backend (new) | enables `G-03`, `T-35`, simulated payments/domain purchase |
| Netlify `_redirects` | frontend | `/api/*  https://<api-host>/api/:splat  200` |

> Port note: Vite dev server runs on **8081** in this repo; the backend `APP_PORT` should not be 8081. Port 8080 may already be in use on this machine; pick e.g. `8090` and set `VITE_API_BASE_URL` accordingly.

### 7.6 Standalone / exported site with the API

Add to `store.config.json`: `"api": { "baseUrl": "https://api.example.com", "storeKey": "roseparfum.com" }`. If present, `standalone/main.tsx` switches the storefront data source to `T-*` and the admin to platform auth; if absent it keeps today's offline localStorage behaviour. Requires CORS to allow the exported site's domain (per-store allowed origins from `stores.domain.name`).

### 7.7 Seeding the demo

A migration/CLI (`POST /admin/seed/demo` guarded by `DEMO_MODE`, or a Mongo seed script) that creates:
- platform user `admin@demo.store` with password `Demo-Admin-2026` (public demo value, **never** reuse in production),
- the 8 sample stores (one per business type) with the real-photo catalogs, 32 orders each, owner membership for that user,
- published designs with the fixed seeds used by the frontend (`4121, 5290, 7314, 3188, 6402, 8821, 2276, 9153`).

### 7.8 Migration strategy (no big bang)

1. Add the API client behind a feature flag; keep the repository interface.
2. Auth + `GET /auth/me` + store list.
3. Read-only admin pages (Overview, Orders, Products…).
4. Mutations (orders, products, categories, discounts, settings).
5. Wizard → `F-01` + provisioning SSE.
6. Public storefront on `T-*` (keep localStorage fallback for the offline export).
7. Remove the Zustand persistence of server entities.

---

## 8. Validation rules to port from the frontend

Server must enforce what the UI enforces today (never trust the client):

| Field | Rule |
| --- | --- |
| Store name | 2-60 chars, trimmed |
| Slogan | ≤ 80 chars (frontend `clampSlogan` cuts at a word boundary > 40 chars) |
| Description | ≤ 500 |
| E-mail | RFC-ish valid, lowercase-normalised |
| Phone | 6-20 chars, digits, spaces, `+ - ( )` |
| Domain | lowercase, strip scheme/trailing slash; not an IPv4; not on the blocked list; FQDN regex `^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$`; `.tn` → ownership reminder |
| Password | `^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}$`; max 72 bytes (BCrypt) |
| Product | title 2-120; slug unique; price ≥ 0; compare-at > price or null; stock integer ≥ 0; SKU unique; category exists; ≤ 10 images; variants ≤ 3 groups × 20 options |
| Discount | code `^[A-Z0-9_-]{3,24}$`; percentage 1-100; fixed > 0; minimum ≥ 0; expiry in future; `usageLimit` ≥ 0 (0 unlimited) |
| Settings | `taxRate` 0-100; shipping, free-shipping threshold ≥ 0; ≥ 1 payment method; payment names from reference list |
| Design | all enums per `types/store.ts`; `radius` 0-40; `baseSize` ∈ {14,15,16,17}; `lineHeight` 1.2-1.9; `headingWeight` ∈ {400…900}; sections contain each of the 13 ids exactly once; palette tokens `#rrggbb`; `text/background` contrast ≥ 4.5, `primaryContrast/primary` ≥ 4.5 (publish blocks otherwise) |
| Order | ≥ 1 line; quantity 1-99; every product `active` and in stock; recomputed totals; `acceptTerms` true; pickup only if `pickupEnabled`; method in `paymentMethods` |
| Images | ≤ 5 MB; MIME allow-list; dimensions ≤ 6000 px; SVG sanitised |
| Customer message | name ≤ 80, message 10-2000, honeypot empty |

---

## 9. Security, rate limits and permissions

### 9.1 Rate limits (Bucket4j + Redis, keyed as shown)

| Scope | Limit | Key |
| --- | --- | --- |
| `A-02` login | 5 / min, lockout after `MAX_LOGIN_ATTEMPTS` (existing) | IP + email |
| `A-01` register | 5 / hour | IP |
| `A-06` forgot password | 3 / hour | IP + email |
| `A-17` 2FA | 5 / 5 min | challenge |
| `F-01` create store | 5 / hour | user |
| `J-01` upload | 30 / 10 min | user |
| `I-04` credential e-mail | 3 / hour | store |
| `T-30` place order | 10 / 10 min | IP + store |
| `T-50` newsletter / `T-52` contact | 5 / 10 min | IP |
| `T-60` events | 120 / min | IP |
| `T-12/T-16` search & list | 120 / min | IP |
| `U-02` shopper login | 5 / min (+ lockout) | IP + email |
| Admin API general | 600 / min | user |

### 9.2 Store permission matrix

| Capability | OWNER | MANAGER | SUPPORT |
| --- | :-: | :-: | :-: |
| View dashboard, orders, products, customers, discounts, design | ✓ | ✓ | ✓ |
| Update order status / tracking / notes | ✓ | ✓ | ✓ |
| Refund, bulk order actions, manual orders | ✓ | ✓ | – |
| Create/edit/delete products & categories | ✓ | ✓ | – |
| Adjust stock | ✓ | ✓ | ✓ |
| Create/edit discounts | ✓ | ✓ | – |
| Edit & publish design | ✓ | ✓ | – |
| Edit settings, pages, shipping, tax, payments | ✓ | ✓ | – |
| Export CSV / ZIP | ✓ | ✓ | – |
| Manage team, security, 2FA requirement | ✓ | – | – |
| Domain, DNS, SSL | ✓ | read | read |
| Delete / restore store, credentials, danger zone | ✓ | – | – |
| Audit log | ✓ | – | – |

### 9.3 Hardening checklist

- Every store-scoped query filters by `storeId` taken from the **path + membership**, never from the body. Integration tests assert cross-tenant `404`.
- Shopper tokens have a distinct `aud`/issuer and are rejected on admin routes (and vice-versa).
- Passwords: BCrypt (existing strength env), never logged; reset/verify tokens hashed at rest, single use.
- Refresh-token reuse detection revokes the family (A-03).
- CORS: explicit origins; per-store origins for exported sites; `allowCredentials` only for platform/admin routes.
- CSP: API keeps `default-src 'self'`; the frontend host sets its own CSP that allows `img-src` from the media CDN (and temporarily `cdn.dummyjson.com`, `covers.openlibrary.org`, `upload.wikimedia.org` until `J-08` ingestion replaces hot-linking).
- Uploads: magic-byte sniffing, re-encode, strip metadata, random keys, private bucket + signed URLs for exports/credentials.
- SSRF guard on `J-08` and webhooks (block private ranges, resolve-then-connect).
- Sanitise rich text (`R-05`) with an allow-list HTML sanitiser.
- Money maths server-side only; totals in `T-30` are recomputed.
- Audit log for auth events (existing), store/design/domain/team/credential/refund/export actions, impersonation.
- Secrets only from env (`JWT_PRIVATE_KEY`, DB, Redis, mail, payment keys). Nothing in the frontend bundle. Rotate the demo account password outside `DEMO_MODE`.
- Soft-deletes + 30-day retention; GDPR export/erase (`B-07`, `O-06`, `U-12`, `U-13`).

**Phase 6 status of this checklist:** done: tenant filter + cross-tenant 404 tests, shopper/platform token separation (both directions, tested), BCrypt/hashed tokens, rate limits (shopper login/register/forgot, newsletter, contact, events, reviews, stock alerts), audit of admin and impersonation, SSRF guard on webhooks (https only, public addresses, no redirects), Swagger off in prod, GDPR export/erase. **Also done:** CORS `allowCredentials` only on `/auth/**` and `/public/stores/*/account/**` (tested); webhook deliveries connect to the IP that passed the SSRF check (TLS verified against the host name). **Known gaps:** rich-text sanitising (`R-05`) and the CSP header live on the frontend host; soft-delete retention is not scheduled.

---

## 10. Indexes

```
users:            { email: 1 } unique
refresh_tokens:   { tokenHash: 1 } unique, { userId: 1, family: 1 }, { expiresAt: 1 } TTL
audit_logs:       { storeId: 1, createdAt: -1 }, { actorId: 1, createdAt: -1 }
stores:           { slug: 1 } unique, { "domain.name": 1 } unique sparse, { ownerId: 1, status: 1 }
store_members:    { storeId: 1, userId: 1 } unique, { userId: 1 }
store_designs:    { storeId: 1, version: -1 } unique, { storeId: 1, state: 1 }
categories:       { storeId: 1, slug: 1 } unique, { storeId: 1, position: 1 }
products:         { storeId: 1, slug: 1 } unique, { storeId: 1, sku: 1 } unique,
                  { storeId: 1, categoryId: 1, status: 1 }, { storeId: 1, stock: 1 },
                  text index { title, description, tags, sku } (per-store filter in query)
orders:           { storeId: 1, number: 1 } unique, { storeId: 1, createdAt: -1 },
                  { storeId: 1, status: 1, createdAt: -1 }, { storeId: 1, customerId: 1 },
                  { storeId: 1, idempotencyKey: 1 } unique sparse
customers:        { storeId: 1, email: 1 } unique, { storeId: 1, totalSpent: -1 }
discounts:        { storeId: 1, code: 1 } unique
shoppers:         { storeId: 1, email: 1 } unique
carts:            { expiresAt: 1 } TTL, { storeId: 1, shopperId: 1 }
reviews:          { storeId: 1, productId: 1, status: 1, createdAt: -1 }
newsletter_*:     { storeId: 1, email: 1 } unique
analytics_events: { storeId: 1, at: -1 }, { at: 1 } TTL 400d
notifications:    { storeId: 1, readAt: 1, createdAt: -1 }
wizard_drafts:    { userId: 1 } unique
jobs:             { storeId: 1, type: 1, state: 1 }, { updatedAt: 1 }
media_assets:     { storeId: 1, kind: 1 }, { sha256: 1 }
```

The repo currently has `auto-index-creation: false` and a `MongoIndexInitializer`; add these there.

---

## 11. Suggested build order

| Phase | Deliverable | Endpoints | Unlocks in the UI |
| --- | --- | --- | --- |
| **0** | (Auth plumbing already exists, see 1.1.) Foundations: package layout (`controller/service/repository/document/dto` per feature), `ProblemDetail` `code` + `errors[]`, pagination helper, `X-Request-Id`, CORS for `:8081`, OpenAPI tags, Postman collection extended | W-05, W-06 | Backend reachable banner |
| **1** | Auth completion | A-06 … A-13 (+ A-14…A-18 later) | Real admin login, forgot password, sessions |
| **2** | Stores + membership + reference data | F-01 (without provisioning), F-02, F-03, F-04, F-07, C-01…C-14, A-05 extension | My stores, wizard reference data |
| **3** | Catalogue & commerce admin | M-*, N-*, O-*, P-*, L-*, J-01 | Products, Categories, Customers, Discounts, Orders pages on real data |
| **4** | Public storefront | T-01 … T-20, T-29, T-30, T-31, T-37, T-50, T-52 | Storefront, cart, checkout → order appears in admin |
| **5** | Dashboard analytics | K-00 … K-06, S-01 … S-05 | Overview, bell, Ctrl+K |
| **6** | Design persistence | Q-*, E-01, E-02, E-05 | Appearance publish/history/restore |
| **7** | Provisioning & domains | G-*, H-*, I-01 … I-04 | Provisioning screen, success screen, Domain page |
| **8** | Export | I-05 … I-08 | ZIP download |
| **9** | Settings, team, 2FA | R-*, A-14 … A-18 | Settings page complete |
| **10** | Shopper accounts, reviews, wishlist, server carts | U-*, T-21…T-28, T-40…T-43, T-53…T-55 | Storefront account area |
| **11** | Super-admin, webhooks, analytics events, import/export CSV | V-*, W-10…W-12, T-60, M-10/M-11 | Operations |

Each phase should ship with: Mockito/MockMvc tests (the repo already has the pattern), Testcontainers-Mongo integration tests for tenant isolation, a Postman folder, and the matching frontend hook + a Vitest test for the API client mapping.

---

## 12. Appendix: payload examples and enums

### 12.1 `POST /stores` (F-01)

```json
{
  "identity": {
    "name": "Maison Néroli",
    "slogan": "Rare botanicals and resonant woods, composed in small batches",
    "description": "An independent perfume studio…",
    "logoMode": "generated-monogram",
    "businessType": "perfume-beauty",
    "language": "en",
    "currency": "USD",
    "country": "France",
    "email": "hello@maisonneroli.com",
    "phone": "+33 1 23 45 67 89",
    "socials": { "instagram": "maisonneroli" }
  },
  "domain": { "name": "maisonneroli.com", "mode": "bought-elsewhere", "registrar": "Cloudflare" },
  "design": { "seed": 4121, "stylePreset": "luxury", "palette": { "background": "#2b1d17", "primary": "#c9a24b", "…": "…" }, "darkMode": "light", "sections": [ { "id": "announcement", "enabled": true, "variant": 1 } ], "content": { "heroTitle": "A scent only you could wear.", "heroSubtitle": "…", "heroCta": "Find your signature", "announcement": "Two fragrance samples with every order" } },
  "settings": { "taxRate": 20, "shippingFlatRate": 6.9, "freeShippingOver": 80, "pickupEnabled": true, "paymentMethods": ["Card", "Cash on delivery"], "checkoutStyle": "one-page", "notificationEmail": "hello@maisonneroli.com" },
  "productCount": 16,
  "catalogSeed": { "type": "perfume-beauty", "language": "en", "seed": 4121 }
}
```
Response `202`:
```json
{ "success": true, "message": "Store created", "data": { "store": { "id": "66f1…", "slug": "maison-neroli", "status": "provisioning" }, "jobId": "66f1…" }, "timestamp": "…" }
```

### 12.2 `POST /public/stores/{storeKey}/orders` (T-30)

```json
{
  "name": "Sara Trabelsi", "email": "sara@example.com", "phone": "+216 20 123 456",
  "address": "12 Rue de Marseille", "city": "Tunis", "postalCode": "1001", "country": "Tunisia",
  "payment": "Cash on delivery", "delivery": "standard", "couponCode": "WELCOME10",
  "lines": [ { "productId": "66f2…", "quantity": 2, "selections": { "size": "M" } } ],
  "acceptTerms": true
}
```
Response `201`:
```json
{ "data": { "orderId": "66f3…", "number": "#1081", "status": "pending", "total": 112.48, "currency": "USD",
            "payment": { "method": "Cash on delivery", "status": "pending" } } }
```

### 12.3 Audit actions (extends the existing enum `REGISTER, LOGIN, LOGIN_FAILED, LOGOUT, REFRESH`)

`PASSWORD_CHANGED, PASSWORD_RESET_REQUESTED, PASSWORD_RESET, EMAIL_VERIFIED, TWO_FACTOR_ENABLED, TWO_FACTOR_DISABLED, SESSION_REVOKED, STORE_CREATED, STORE_UPDATED, STORE_DELETED, STORE_RESTORED, STORE_SUSPENDED, DESIGN_PUBLISHED, DESIGN_RESTORED, DOMAIN_CHANGED, DOMAIN_VERIFIED, SSL_ISSUED, CREDENTIALS_REVEALED, CREDENTIALS_EMAILED, EXPORT_CREATED, MEMBER_INVITED, MEMBER_ROLE_CHANGED, MEMBER_REMOVED, ORDER_STATUS_CHANGED, ORDER_REFUNDED, PRODUCT_DELETED, DISCOUNT_CHANGED, SETTINGS_CHANGED, IMPERSONATION_STARTED`.

### 12.4 Error code catalogue

| `code` | HTTP | Meaning |
| --- | --- | --- |
| `VALIDATION_FAILED` | 400 | Bean validation; see `errors[]` |
| `BAD_REQUEST` | 400 | Malformed JSON / params |
| `UNAUTHENTICATED` | 401 | No/invalid token |
| `TOKEN_EXPIRED` | 401 / 410 | Access token or reset/verify link expired |
| `BAD_CREDENTIALS` | 401 | Wrong email/password |
| `TWO_FACTOR_REQUIRED` | 401 | Challenge pending |
| `TWO_FACTOR_INVALID` | 401 | Wrong TOTP/recovery code |
| `FORBIDDEN` | 403 | Role too low / no membership |
| `STORE_SUSPENDED` | 403 / 503 | |
| `NOT_FOUND` | 404 | |
| `EMAIL_TAKEN` | 409 | |
| `SLUG_TAKEN` | 409 | |
| `SKU_TAKEN` | 409 | |
| `CODE_TAKEN` | 409 | Discount code |
| `DOMAIN_TAKEN` | 409 | |
| `CURRENCY_LOCKED` | 409 | Orders exist |
| `CATEGORY_NOT_EMPTY` | 409 | |
| `ASSET_IN_USE` | 409 | |
| `STALE_VERSION` | 409 | `If-Match` mismatch |
| `ALREADY_REVEALED` | 410 | One-time credentials |
| `INVALID_TRANSITION` | 422 | Order status change not allowed |
| `OUT_OF_STOCK` | 422 | `{ productId, available }` |
| `PRICE_CHANGED` | 422 | Client total ≠ server total |
| `COUPON_NOT_FOUND` / `COUPON_INACTIVE` / `COUPON_EXPIRED` / `COUPON_MIN_NOT_MET` / `COUPON_LIMIT_REACHED` | 422 | |
| `PICKUP_DISABLED` / `PAYMENT_METHOD_DISABLED` | 422 | |
| `CONTRAST_FAILED` | 422 | Publish blocked by AA check |
| `DOMAIN_INVALID` / `DOMAIN_BLOCKED` | 422 | |
| `DNS_NOT_VERIFIED` | 422 | SSL requested too early |
| `ACCOUNT_LOCKED` | 423 | + `Retry-After` |
| `RATE_LIMITED` | 429 | + `Retry-After` |
| `INTERNAL_ERROR` | 500 | |

### 12.5 Enumerations (single source of truth = `src/types/store.ts`)

- `StoreStatus`: `provisioning | live` (+ `suspended | deleted` server side)
- `BusinessType`: `fashion, perfume-beauty, electronics, food-grocery, home-decor, jewelry, sports, books-stationery, kids-toys, general`
- `Language`: `en, fr, ar` · `Currency`: `TND, EUR, USD, MAD, DZD, AED, SAR`
- `OrderStatus`: `pending, confirmed, shipped, delivered, cancelled` · `paymentStatus`: `pending, paid, refunded`
- `Discount.type`: `percentage, fixed, shipping`
- `Product.status`: `active, draft` (+ `archived`)
- `team role`: `Owner, Manager, Support` (store roles `OWNER, MANAGER, SUPPORT`)
- `checkoutStyle`: `one-page, three-step`
- `domain.mode`: `bought-elsewhere, bought-through-platform` · `dnsStatus`: `pending, propagating, verified` · `sslStatus`: `pending, issued`
- `stylePreset`: `minimal, luxury, streetwear, organic, playful, brutalist, futuristic, vintage`
- `darkMode`: `light, dark, both`
- Provisioning step ids: `validate, workspace, design, pages, catalog, admin-ui, account, dns, tls, redirects, health, live`
- Section ids: `announcement, header, hero, categories, products, promo, story, testimonials, features, instagram, newsletter, faq, footer`

### 12.6 Endpoint count

| Group | Endpoints |
| --- | ---: |
| A Auth | 18 |
| B Account | 7 |
| C Reference | 14 |
| D Drafts | 4 |
| E Design engine | 7 |
| F Stores | 13 |
| G Provisioning | 7 |
| H Domains | 11 |
| I Success / export | 11 |
| J Media | 8 |
| K Analytics | 12 |
| L Orders | 13 |
| M Products | 16 |
| N Categories | 6 |
| O Customers | 8 |
| P Discounts | 7 |
| Q Appearance | 12 |
| R Settings / team / security | ~25 |
| S Notifications / search / audit | 7 |
| T Public storefront | ~55 |
| U Shopper accounts | ~17 |
| V Super-admin | 12 |
| W System / webhooks | 10 |
| **Total** | **≈ 300** |

Of these, **5 exist today** (A-01 … A-05) plus the actuator/Swagger routes. The minimum set for a working demo against this frontend is phases 0-4 (≈ 90 endpoints).
