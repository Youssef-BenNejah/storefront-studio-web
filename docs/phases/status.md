# Phase status (update at the end of every phase)

| Phase | Backend | Postman | Frontend on API | Browser-verified | Delivered |
| --- | --- | --- | --- | --- | --- |
| 0 Foundation + auth | - | - | - | - | - |
| 1 Stores + reference | done (93 unit + 19 IT) | 29 requests / 48 assertions green | wizard, drafts, My stores | done | waiting for OK |
| 2 Catalog admin | - | - | - | - | - |
| 3 Storefront + orders | - | - | - | - | - |
| 4 Dashboard/design/settings | - | - | - | - | - |
| 5 Provisioning/domains/export | - | - | - | - | - |
| 6 Shoppers/engagement/ops | - | - | - | - | - |

## Still local-only in the frontend (shrinks each phase)
In API mode (`VITE_API_BASE_URL` set) the following now come from the server: reference lists (palettes, fonts,
business types), the wizard draft, domain check, store create, My stores list/counts/uniqueness, delete.
Still local (Zustand/localStorage `storefront-studio-state`):
- **Catalog, orders, customers, discounts, analytics**: the storefront, admin and thumbnails regenerate the catalog
  locally from the store's design seed (`storeFromApi` in `src/api/stores.ts`). Server counts are shown on the cards. (phase 2-3)
- **Store admin login**: opened stores use the demo password (`Demo-Admin-2026`) locally until real store admins exist. (phase 5)
- **Provisioning screen**: simulated timers; the server already reports the store `live`, DNS/SSL stay `pending`. (phase 5)
- **Surprise me and the live uniqueness meter** run locally by design; E-02 scores the review step.
- **Admin edits** (Appearance, Settings, Domain page) change only the local copy: F-04/F-05 are not called yet. (phase 4)
- **Duplicate design** uses F-03 data + D-02 (no F-06); thumbnails (F-12), restore (F-08), compare (F-11), E-04..E-07 are not built.
- **Draft write throttle** (1/second) is not enforced by the server; the client debounces 1.2 s.
- Local mode (no `VITE_API_BASE_URL`) is unchanged: demo stores are still seeded in the browser.
