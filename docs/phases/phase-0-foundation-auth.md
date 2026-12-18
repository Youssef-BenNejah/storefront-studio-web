# Phase 0: Foundation + complete auth

**Goal:** a solid base every later phase reuses, and real sign-in from the frontend.
**Spec refs:** `BACKEND-API.md` §1.1 (already built), §2.5 (cookies/CORS), §3 (conventions), A-06…A-13, §9.1.
**Already exists, do not rebuild:** register, login, refresh, logout, me, JWT, blacklist, lockout, login rate limit, audit, problem+json.

## Scope

| ID | Endpoint | Notes |
| --- | --- | --- |
| W-05/W-06 | `GET /api/v1/version`, `GET /api/v1/ping` | public |
| A-05+ | `GET /auth/me` | add `fullName`, `emailVerified`, `stores:[{storeId,name,role}]` (empty until phase 1) |
| A-01+ | `POST /auth/register` | optional `fullName` |
| A-06 | `POST /auth/forgot-password` | always 202; log the link (mail sender interface, console impl) |
| A-07 | `POST /auth/reset-password` | revokes all sessions |
| A-08 | `POST /auth/change-password` | revokes other sessions |
| A-09/A-10 | `verify-email`, `resend-verification` | token hashed, single use |
| A-11/A-12/A-13 | sessions list / revoke / logout-all | needs `ip`, `userAgent`, `family` on refresh tokens |

Not in this phase: 2FA (A-14…A-18), moved to phase 4 with Settings.

## Cross-cutting work

- `GlobalExceptionHandler`: add `code` and `errors[]` to every problem body (catalogue §12.4); stop using `yourapp.com` type URLs.
- Pagination helper `PageResponse<T>` + `PageRequestParams` (`page`, `pageSize` max 100, `sort`).
- `X-Request-Id` filter (echo + MDC).
- Refresh reuse detection: reusing a rotated token revokes the whole `family`.
- CORS: `ALLOWED_ORIGINS` includes `http://localhost:8081`. Decide cookie mode (§2.5): same-site proxy keeps `Strict`; cross-site needs `None; Secure`.
- Rate limits (§9.1): extend `RateLimitingFilter` for register (5/h/IP), forgot-password (3/h), keyed per rule.
- Indexes in `MongoIndexInitializer`: `password_resets`, `email_verifications`, `refresh_tokens(userId,family)`.
- Mail: `MailService` interface with a logging implementation (real SMTP later).

## Prompt A: implement backend

```
Work in C:\Users\ops\Desktop\Nouveau dossier (12)\backend. Read docs in
C:\Users\ops\Desktop\Nouveau dossier (12)\screenshot-perfect\docs\phases\phase-0-foundation-auth.md and
BACKEND-API.md sections A-06..A-13, 3, 9.1. Do NOT read .env.
Implement the Scope and Cross-cutting work. Keep existing endpoints' behaviour. Follow existing code style
(tabs, Lombok, MapStruct). Add Javadoc only where non-obvious. Run ./mvnw -q verify after each group of changes.
```

## Prompt B: test backend

```
Add tests: MockMvc for every new endpoint (200/400/401/409/429 paths), service tests for reset/verify token
expiry and single use, refresh-reuse revokes family, change-password revokes other sessions, forgot-password
returns 202 for unknown email (no enumeration), error body has code + errors[].
Extend postman/advanced-auth-api.postman_collection.json with a "Phase 0" folder (reset flow using the logged
link via env variable, sessions, change password). Start the API on port 8090 and run:
postman collection run postman/advanced-auth-api.postman_collection.json
Everything must pass; fix failures before continuing.
```

## Prompt C: consume in the frontend

```
In C:\Users\ops\Desktop\Nouveau dossier (12)\screenshot-perfect:
1. Create src/api/client.ts per BACKEND-API.md §7.2 (base URL from VITE_API_BASE_URL, credentials include,
   in-memory access token, single-flight refresh on 401, ApiError {status, code, detail, errors},
   Idempotency-Key helper, X-Request-Id).
2. Make src/lib/auth/session.ts use the client in API mode; on app start call /auth/refresh then /auth/me.
3. Auth page: add "Forgot password?" (A-06) and a reset page /reset-password?token= (A-07); show backend
   field errors from errors[].
4. Nav: show user email and sign-out via A-04. Add Settings-free "Change password" dialog (A-08).
5. Add .env.example with VITE_API_BASE_URL=http://localhost:8090.
Keep local mode working when the variable is unset. Run tsc and vitest; add vitest tests for the client
(refresh retry, error mapping).
```

## Prompt D: verify and deliver

```
Start backend (port 8090) and frontend (8081). In the browser: sign up, reload (session survives), sign out,
sign in, wrong password shows error, 5 wrong passwords gives lockout message, forgot/reset flow with the logged
link, change password, sessions list if exposed. Check 375px and 1280px. Report results and anything unverified.
```

## Definition of done

- [ ] `./mvnw verify` green, Postman run green
- [ ] Frontend `tsc` + `vitest` green
- [ ] Browser flow above verified with the real API
- [ ] `BACKEND-API.md` §1.1 and statuses updated
- [ ] Report delivered; waiting for OK to start phase 1
