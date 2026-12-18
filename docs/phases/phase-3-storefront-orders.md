# Phase 3: Public storefront API, checkout, orders

**Goal:** a shopper can browse a generated store, pay at checkout and the order appears in admin, all on the API.
**Spec refs:** T-01…T-20, T-29…T-31, T-36, T-37, L-01…L-13, §4.5 (orders), §8 (order rules), §9.1.
**Depends on:** phase 2.

## Scope

| Group | Endpoints |
| --- | --- |
| Bootstrap | T-01 `/public/stores/{storeKey}/config` (storeKey = id, slug or domain; honour `X-Store-Domain`), T-02, T-03 pages, T-07 home |
| Catalogue | T-10…T-19 (filters, facets, sort `featured|low|high|new|rated`, search suggestions, batch) |
| Pricing | T-20 `cart/price`, T-29 coupon validate. Must equal `calculateCart` in `src/lib/cart.ts` exactly |
| Checkout | T-30 place order (re-price, atomic stock decrement, upsert customer by email, coupon `used++`, per-store atomic number sequence starting 1049, idempotency), T-31 guest lookup, T-33 cancel, T-36 shipping quote, T-37 checkout config |
| Orders admin | L-01…L-13 (status transitions rule in L-04, refund simulated, bulk, CSV, invoice PDF last) |
| Side effects | update customer aggregates, notification row `order.new`, order e-mail through `MailService` |

Payments: `Card`/`Cash on delivery` simulated; `T-34/T-35` only when `DEMO_MODE=true`.
Caching: GET public responses `Cache-Control: public, max-age=60` + ETag. Rate limits: `T-30` 10/10min/IP+store.

## Prompt A: backend

```
Backend repo. Read docs/phases/phase-3-storefront-orders.md, BACKEND-API.md T-*, L-*, 4.5, 8, and the frontend
src/lib/cart.ts + src/storefront/ctx.tsx (placeOrder) for exact pricing semantics: coupon eligible only if
active, subtotal >= minimum, usageLimit == 0 or used < usageLimit, not expired; shipping free when pickup or
subtotal - discount >= freeShippingOver or shipping coupon; tax = (subtotal - discount) * taxRate / 100.
Implement packages storefront, order. Stock decrement must be atomic (findAndModify) and orders must snapshot
line title/price. Never trust client totals.
```

## Prompt B: test

```
Parameterised tests proving T-20 equals the frontend calculateCart for at least 20 cases (copy fixtures from
src/lib/cart tests). Concurrency test: 2 parallel orders for the last unit, exactly one succeeds
(OUT_OF_STOCK for the other). Idempotency replay. Invalid status transitions 422. Guest lookup needs matching
email. Cross-tenant: store A product id in store B cart is rejected. Postman "Phase 3": browse, price, order,
admin list/update status. Run on port 8090.
```

## Prompt C: frontend

```
Frontend repo. Storefront (src/storefront/*): load Store via T-01 instead of Zustand; collections/product/
search/quick view via T-10..T-19 hooks; keep cart and wishlist in localStorage but call T-20 for authoritative
totals before checkout and show server errors (OUT_OF_STOCK, COUPON_*, PRICE_CHANGED) in the UI; placeOrder
calls T-30 with an Idempotency-Key; order confirmation uses T-31. The standalone build keeps its offline mode
when config has no api block. Admin Orders page: L-* hooks (filters, sort, paging, bulk, CSV, status/tracking/
notes). Remove addOrder/updateOrder usage. Update status.md. tsc + vitest green.
```

## Prompt D: verify and deliver

```
Browser with API: open a demo store at 375px and 1280px, filter/sort, add variant product, apply a coupon,
checkout with pickup and standard, confirm order page; in admin see it, move pending to confirmed to shipped,
add tracking, cancel another and check stock returned. Try ordering more than stock. Report with numbers.
```

## Definition of done

- [ ] `verify` + Postman green; pricing parity and concurrency tests pass
- [ ] Storefront + Orders admin run on the API, standalone offline still works
- [ ] Report delivered; waiting for OK
