# Phase 6: Shopper accounts, engagement, analytics events, super-admin, webhooks

**Goal:** finish the storefront extras and operations. Last phase.
**Spec refs:** U-01…U-13, T-21…T-28, T-40…T-43, T-50…T-57, T-60, V-01…V-12, W-10…W-12, R-30…R-32, M-10/M-11 (if postponed), §9.3.
**Depends on:** phase 5.

## Scope

| Group | Endpoints |
| --- | --- |
| Shoppers | U-01…U-13 under `/public/stores/{storeKey}/account`; separate JWT audience `shopper:{storeId}`, separate cookie `sf_refresh`; guest orders link to the account by email |
| Cart/wishlist | server carts T-21…T-28 (TTL), wishlist T-40…T-43 with merge after login |
| Engagement | newsletter T-50/T-51 (double opt-in), contact T-52 (honeypot, rate limit), reviews T-53/T-54 (moderation queue in admin), stock alerts T-55, testimonials T-56 |
| Analytics | T-60 event beacon, daily rollup job, K-07…K-10 switch from derived to real |
| Super-admin | V-01…V-12 (role ADMIN, audit everything, impersonation) |
| Webhooks | R-30…R-32 outbound with HMAC signature and retries; W-10…W-12 inbound |
| Hardening | review §9.3 checklist, disable Swagger in prod profile, GDPR export/erase (B-07, O-06, U-12, U-13) |

## Prompt A: backend

```
Backend repo. Read docs/phases/phase-6-shoppers-engagement-ops.md and the BACKEND-API.md sections it lists.
Implement packages shopper, engagement, analytics, admin, webhook. Shopper tokens must be rejected on
platform/admin routes and platform tokens on shopper routes. Add admin-side review moderation, newsletter
and contact inbox endpoints under /stores/{storeId}/... for MANAGER+.
```

## Prompt B: test

```
Tests: token audience separation both ways; shopper lockout and rate limits; wishlist/cart merge; double
opt-in; honeypot; review moderation; events beacon validation and rollup maths; impersonation audit entry and
15-minute expiry; webhook signature and retry with backoff; GDPR erase anonymises PII but keeps order totals.
Run the whole Postman collection (all phases) as a regression: it must stay green.
```

## Prompt C: frontend

```
Frontend repo. Storefront Account page on U-*, wishlist/cart merge on login, newsletter forms T-50, contact
form T-52, product reviews T-53/T-54 and stock alerts, analytics beacon T-60 (respect Do Not Track). Admin:
inboxes for reviews/newsletter/contact, Overview traffic cards on real data. Platform super-admin pages are
optional: add a minimal /admin-platform route only if requested. Remove remaining localStorage server-data
paths listed in status.md. tsc + vitest green.
```

## Prompt D: verify, regress and deliver

```
Full regression with the API: run mvnw verify, the full Postman collection, tsc, vitest, then a browser
walkthrough of the complete journey: sign up, create store, provision, add products, shopper registers and
orders, admin fulfils, dashboard reflects, export ZIP. 375px and 1280px. Update README and BACKEND-API.md
statuses, list remaining gaps, then deploy only if the user asks.
```

## Definition of done

- [ ] Whole regression green; no feature left on localStorage except the intentional offline standalone export
- [ ] Docs updated; final report delivered
