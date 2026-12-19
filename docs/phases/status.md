# Phase status (update at the end of every phase)

| Phase | Backend | Postman | Frontend on API | Browser-verified | Delivered |
| --- | --- | --- | --- | --- | --- |
| 0 Foundation + auth | - | - | - | - | - |
| 1 Stores + reference | done (93 unit + 19 IT) | 29 requests / 48 assertions green | wizard, drafts, My stores | done | waiting for OK |
| 2 Catalog admin | done (107 unit + 37 IT, `verify` green) | 241 requests / 371 assertions green | Products, Categories, Customers, Discounts | done (1280px + 375px, B gets 404) | waiting for OK |
| 3 Storefront + orders | - | - | - | - | - |
| 4 Dashboard/design/settings | - | - | - | - | - |
| 5 Provisioning/domains/export | - | - | - | - | - |
| 6 Shoppers/engagement/ops | - | - | - | - | - |

## Still local-only in the frontend (shrinks each phase)
In API mode (`VITE_API_BASE_URL` set) the following now come from the server: reference lists (palettes, fonts,
business types), the wizard draft, domain check, store create, My stores list/counts/uniqueness, delete.
Still local (Zustand/localStorage `storefront-studio-state`):
- **Orders, analytics**: still regenerated locally from the store's design seed (`storeFromApi` in `src/api/stores.ts`). Server counts are shown on the cards. (phase 3-4)
- **Catalog data is on the API since phase 2**: Products, Categories, Customers, Discounts admin pages read and write the server
  (`src/api/catalog.ts`); product images upload through J-01. Not yet on the server: Overview, Orders, the storefront, ⌘K and
  thumbnails still read the locally generated catalog, so an edit made in Products does not show there until phase 3-4.
- Phase 2 gaps: M-10 CSV *import*, M-08 stock adjust UI, M-12 gallery reorder, O-04 customer edit/O-05 create/O-06 erase/O-08 email,
  P-07 usage, J-04 media library and J-06..J-08 have no UI yet (endpoints exist and are tested).
- **Store admin login**: opened stores use the demo password (`Demo-Admin-2026`) locally until real store admins exist. (phase 5)
- **Provisioning screen**: simulated timers; the server already reports the store `live`, DNS/SSL stay `pending`. (phase 5)
- **Surprise me and the live uniqueness meter** run locally by design; E-02 scores the review step.
- **Admin edits** (Appearance, Settings, Domain page) change only the local copy: F-04/F-05 are not called yet. (phase 4)
- **Duplicate design** uses F-03 data + D-02 (no F-06); thumbnails (F-12), restore (F-08), compare (F-11), E-04..E-07 are not built.
- **Draft write throttle** (1/second) is not enforced by the server; the client debounces 1.2 s.
- Local mode (no `VITE_API_BASE_URL`) is unchanged: demo stores are still seeded in the browser.
