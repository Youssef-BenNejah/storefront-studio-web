# Phase 1: Stores, membership, reference data, wizard

**Goal:** a signed-in user can run the wizard, create a store (status `live` immediately, provisioning simulated later in phase 5) and see it in My stores.
**Spec refs:** §2.1, §4.2, §4.3, C-01…C-12, D-01…D-03, E-01…E-03, F-01…F-11, H-01, §8 validation.
**Depends on:** phase 0 delivered.

## Scope

| Group | Endpoints |
| --- | --- |
| Reference (public, cacheable, ETag) | C-01 … C-12, C-14 (data = the constants now in `src/lib/data` and `src/lib/design`) |
| Drafts | D-01 get, D-02 put, D-03 delete |
| Design engine | E-01 surprise, E-02 uniqueness, E-03 contrast (port `lib/design/*` logic; E-01 must be deterministic by seed) |
| Domain validation | H-01 `POST /domains/validate` |
| Stores | F-01 create, F-02 list, F-03 get, F-04 patch identity, F-05 locale, F-07 delete (soft), F-09 slug-available, F-10 summary |
| Auth | A-05 now returns real `stores[]` |

Create store (F-01): body = wizard data without password; creates `stores`, OWNER `store_members`, design v1 (published), seeded catalog (copy of what `generateCatalog` + `realCatalog.json` produce: **move that JSON into the backend as a classpath resource** and serve it via C-12), status `live`. `Idempotency-Key` required.

Collections: `stores`, `store_members`, `store_designs`, `wizard_drafts`, plus categories/products written by the seed (phase 2 adds their endpoints). Indexes per §10.

## Prompt A: backend

```
Backend repo, read docs/phases/phase-1-stores-reference.md and BACKEND-API.md sections 4.2, 4.3, 8, C-*, D-*,
E-*, F-*, H-01. Implement the Scope in packages store, reference, draft, design. Add a StoreAccessService
(resolve store by path id, check membership + minimum role, 404 on non-member) used by every store route.
Port: palettes, font pairs, option lists, business types, uniqueness scoring, contrast math, validateDomain,
catalog seeds (JSON resource copied from screenshot-perfect/src/lib/data/realCatalog.json).
Add indexes. Run ./mvnw -q verify frequently.
```

## Prompt B: test

```
Tests: reference endpoints return the same counts as the frontend constants (14 palettes, 16 font pairs, 10
business types); E-01 same seed gives same design; E-02 score in 0..100 and deterministic; F-01 validations
(slogan > 80, bad domain, blocked domain, duplicate domain 409, idempotency replay returns same store);
tenant isolation: user B gets 404 on user A's GET/PATCH/DELETE; role checks; soft delete hides from list.
Testcontainers-Mongo for integration. Postman "Phase 1" folder: register 2 users, create store as A, list,
isolation check as B. Run postman collection run on port 8090.
```

## Prompt C: frontend

```
Frontend repo. Add src/api/{reference,drafts,design,stores}.ts as TanStack Query hooks. Switch:
- Wizard reference data (business types, palettes, fonts, currencies, countries, registrars) to C-* with
  the local constants as offline fallback only when VITE_API_BASE_URL is unset.
- Save draft / resume / start over to D-*.
- Surprise me + uniqueness meter: keep instant local computation, call E-02 for the final authoritative
  score on the review step.
- Domain step: H-01.
- Create my store: F-01 with Idempotency-Key, then navigate to the existing provisioning screen (still
  simulated locally until phase 5) and finally /create/done/:id using the server store.
- My stores page: F-02/F-10, delete F-07, duplicate design uses F-03 + draft D-02.
- Storefront/admin of the created store still read local data until phases 2-3: keep a clear TODO list in
  docs/phases/status.md of what is still local.
Remove the seeded localStorage demo stores in API mode; add a backend seed (CLI runner, DEMO_MODE only) that
creates admin@demo.store with the 8 demo stores (fixed seeds listed in BACKEND-API.md 7.7).
Run tsc + vitest, add tests for the hooks' mapping.
```

## Prompt D: verify and deliver

```
Run both apps. Browser: sign in as demo admin, My stores lists 8 stores, create a new store through all wizard
steps (resume a draft midway after reload), it appears in My stores with correct counts, sign in as another
user and confirm they see none and cannot open the other store's id (404). 375px + 1280px. Report.
```

## Definition of done

- [x] `verify` + Postman green; isolation tests present
- [x] Wizard and My stores run entirely on the API
- [x] Demo seed works; `status.md` lists remaining local-only data
- [x] Report delivered; waiting for OK
