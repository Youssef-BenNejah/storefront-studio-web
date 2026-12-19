# Phase 2: Catalog admin (products, categories, customers, discounts, media)

**Goal:** the admin pages for catalog data run on the API.
**Spec refs:** §4.5, J-01, J-04…J-08, M-01…M-16, N-01…N-06, O-01…O-08, P-01…P-07, §8.
**Depends on:** phase 1 (stores, membership, seeded catalog).

## Scope

| Group | Endpoints | Notes |
| --- | --- | --- |
| Media | J-01 upload (multipart, 5 MB, re-encode, strip EXIF), J-04 list, J-06, J-07, J-08 from-url | Storage interface; local disk impl now, S3/R2 later. Serve under `/media/**` |
| Products | M-01…M-09, M-12…M-16 | M-10/M-11 CSV import/export last in this phase if time allows |
| Categories | N-01…N-06 | reorder, delete with `moveTo` |
| Customers | O-01…O-07 | aggregates `ordersCount/totalSpent/lastOrderAt` start at 0, updated in phase 3 |
| Discounts | P-01…P-07 | `usageLimit 0 = unlimited`, code `^[A-Z0-9_-]{3,24}$` |

All under `/api/v1/stores/{storeId}/…` with roles from §9.2 (SUPPORT read, MANAGER write, OWNER delete customers).

## Prompt A: backend

```
Backend repo. Read docs/phases/phase-2-catalog-admin.md and BACKEND-API.md M-*, N-*, O-*, P-*, J-*, 4.5, 8.
Implement packages catalog, customer, discount, media using StoreAccessService from phase 1. Product rules:
slug/sku unique per store (409 SLUG_TAKEN/SKU_TAKEN), compareAtPrice > price or null, <= 10 images,
<= 3 variant groups, soft delete, stock movements log for M-08. Filtering, sorting and paging per section 3.4.
Add indexes (section 10) in MongoIndexInitializer. Media: magic-byte sniffing, size limit, SVG sanitising.
```

## Prompt B: test

```
Unit + integration tests: unique constraints, validation matrix from section 8, bulk actions partial failure
report, category delete with and without moveTo, discount code rules, upload rejects wrong MIME/oversize,
tenant isolation on every resource type (B gets 404 on A's product/category/customer/discount/asset), role
matrix (SUPPORT cannot POST product). Postman "Phase 2" folder covering CRUD for each resource.
```

## Prompt C: frontend

```
Frontend repo. Replace the Zustand mutations saveProduct, deleteProduct, category and discount edits and
customer reads with src/api/{products,categories,customers,discounts,media}.ts hooks (invalidate queries on
mutation). Admin pages: Products (table filters/sort/paging server-side, drawer form maps errors[] to fields,
image upload via J-01 replacing processLogoFile data URLs, bulk actions, duplicate, CSV), Catalog tabs
(categories reorder arrow buttons call N-05, discounts toggle P-05, customers list/detail O-*).
Client must stop generating ids. Keep UI identical; add loading skeletons and error toasts using ApiError.code.
Update docs/phases/status.md. tsc + vitest green.
```

## Prompt D: verify and deliver

```
Browser, API running: create/edit/duplicate/delete a product with image upload, duplicate SKU shows field
error, reorder categories, create discount, search customers. Reload to confirm persistence. Check 375px and
1280px. As user B confirm 404 on A's store admin. Report results and gaps.
```

## Definition of done

- [x] `verify` + Postman green, isolation + role tests present
- [x] Products, Categories, Customers, Discounts admin pages fully on API
- [x] `status.md` updated; report delivered; waiting for OK
