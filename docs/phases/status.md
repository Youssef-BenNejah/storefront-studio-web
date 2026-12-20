# Phase status (update at the end of every phase)

| Phase | Backend | Postman | Frontend on API | Browser-verified | Delivered |
| --- | --- | --- | --- | --- | --- |
| 0 Foundation + auth | done (register, login, refresh, logout, reset, change password, sessions, 2FA; covered by `AuthControllerTest`/`AuthServiceTest` + Phase 0 Postman folder) | green | sign in / sign up / reset / verify, session survives reload | done (login re-verified in the 2026-12-19 audit) | approved |
| 1 Stores + reference | done (93 unit + 19 IT) | 29 requests / 48 assertions green | wizard, drafts, My stores | done | approved |
| 2 Catalog admin | done (107 unit + 37 IT, `verify` green) | 241 requests / 371 assertions green | Products, Categories, Customers, Discounts | done (1280px + 375px, B gets 404) | approved |
| 3 Storefront + orders | done (136 unit + 46 IT incl. 29 pricing-parity cases, `verify` green) | 92 requests / 156 assertions green | Storefront (catalogue, cart pricing, coupons, checkout, order page), Orders admin | done (1280px + 375px, B gets 404, over-stock refused) | **delivered, approved** |
| 4 Dashboard/design/settings | done (144 unit + 54 IT, `verify` green with `DEMO_MODE=false`; Checkstyle clean) | 136 requests / 216 assertions green | Overview (K-00), bell + SSE, Ctrl+K, Appearance (autosave/publish/restore/preview), Settings, Team, 2FA, Audit | done (1280px + 375px, manager sees no Team, 2FA code + recovery code) | **delivered, approved** |
| 5 Provisioning/domains/export | done (144 unit + 80 IT incl. 26 in `Phase5ApiIT`, `verify` green with `DEMO_MODE=false`) | 516 requests / 823 assertions green (full collection; Phase 5 folder = 47 requests) | Provisioning (G-01..G-07, SSE G-02), Success (I-01..I-04, I-10/I-11), admin Domain page (H-*), Export modal (I-05..I-09), wizard sends the admin block | done (create, live SSE, DNS wait + skip, reveal once, ZIP + offline site, Domain page) | **delivered, approved** |
| 6 Shoppers/engagement/ops | done (148 unit + 99 IT incl. 19 in `Phase6ApiIT`, `verify` green with `DEMO_MODE=false`) | 640 requests / 1006 assertions green (full collection; Phase 6 folder = 124 requests) | Storefront account (U-*), server wishlist + merge, newsletter, contact (honeypot), reviews + stock alerts, analytics beacon (DNT/GPC respected), admin Inbox, Overview traffic on real data | done (1280px + 375px, both rounds: stock alert, register/login, review → moderation → public; server cart across reloads, profile, address book, checkout pre-fill, reset and newsletter links, share link, webhooks, platform admin incl. impersonation) | approved |

## Still local-only in the frontend (shrinks each phase)
In API mode (`VITE_API_BASE_URL` set) the following now come from the server: reference lists (palettes, fonts,
business types), the wizard draft, domain check, store create, My stores list/counts/uniqueness, delete.
Still local (Zustand/localStorage `storefront-studio-state`):
- **Phase 4 moved to the API**: Overview (K-00, K-09, orders and low stock), bell (S-01..S-04 incl. SSE), ⌘K (S-05), Appearance
  (Q-01..Q-07, E-07 preview), Settings (R-01..R-06, F-04), Team (R-10..R-14, R-20/R-21), 2FA (A-14..A-18), audit (S-06, OWNER only).
- **Phase 4 gaps**: K-07..K-10 are derived/simulated (visitors are labelled simulated); Q-10..Q-12, E-04, E-06, R-22 and S-07 are
  not built; the audit log has no `targetType` filter; notifications are store-wide (one shared read state); the SSE hub is
  single-node; `twoFactorRequired` is stored but not enforced at member login; Q-09 creates a new published version.
- **Catalog data is on the API since phase 2**: Products, Categories, Customers, Discounts admin pages read and write the server
  (`src/api/catalog.ts`); product images upload through J-01. The shopper's storefront now loads T-01 + T-10 + T-12 (live stores only).
- Phase 2 gaps: M-10 CSV *import*, M-08 stock adjust UI, M-12 gallery reorder, O-04 customer edit/O-05 create/O-06 erase/O-08 email,
  P-07 usage, J-04 media library and J-06..J-08 have no UI yet (endpoints exist and are tested).
- **Phase 3 gaps**: the storefront filters/sorts the loaded catalogue in the browser instead of calling T-12 per filter; legal pages come
  from local defaults (T-03 exists, not wired); shopper account and wishlist stay local (cart, wishlist and recently viewed live in
  localStorage by design); server carts T-21..T-28, magic-link lookup T-32, strings/sitemap/manifest T-04..T-06 are not built;
  order delete (L-13) and manual order (L-03) have endpoints but no UI.
- **Phase 5 moved to the API**: provisioning (job + replayable SSE, retry/cancel; demo checkbox and Skip map to G-07/G-03), success
  screen (credentials revealed once via I-02, "I saved it" = I-03, QR from the server), Domain admin page (H-04..H-11), ZIP export as a
  job (I-06..I-08, signed link + bearer). The local timers (`pipeline.ts` runners) only run when `VITE_API_BASE_URL` is unset.
- **Phase 5 gaps**: certificates and domain purchase are simulated (no ACME / registrar); H-03 purchase has no UI; the opened-store
  admin preview inside the app still signs in with the demo password locally (the real admin account works against the API);
  the dev `.env` has `DEMO_MODE=true`, so run the Orders IT with `DEMO_MODE=false`.
- **Surprise me and the live uniqueness meter** run locally by design; E-02 scores the review step.
- **Duplicate design** uses F-03 data + D-02 (no F-06); thumbnails (F-12) and compare (F-11) are not built.
- **Draft write throttle** (1/second) is not enforced by the server; the client debounces 1.2 s.
- Local mode (no `VITE_API_BASE_URL`) is unchanged: demo stores are still seeded in the browser.

- **Phase 6 moved to the API**: shopper account and orders (U-*), wishlist (T-40..T-43, merged after login), newsletter (double opt-in),
  contact form, reviews and stock alerts, analytics beacon (T-60), admin Inbox (reviews moderation, subscribers, messages), Overview visitors
  (real, no longer labelled simulated). In API mode the opened-store admin no longer asks for the local demo password: the platform session
  (F-03) is the sign-in.
- **Phase 6 follow-up (also on the API)**: server cart (T-21..T-28: saved on every change, merged into the account's cart after sign-in, token in
  this browser while anonymous), profile + address book + change password (U-06/U-08/U-11), forgot/reset password (U-07, page `/account/reset?token=`),
  newsletter confirm/unsubscribe landing pages (`/newsletter/confirm|unsubscribe?token=`), Testimonials section from T-56 (hidden until a review is
  approved), admin Webhooks page (R-30..R-32, secret shown once, deliveries list), minimal platform admin at `/admin-platform` (V-01..V-05, V-07,
  V-09, V-12: metrics, users, stores incl. suspend, audit log, flags). CORS credentials now only on `/auth/**` and `/public/stores/*/account/**`
  (everything else is bearer-only, `credentials: "omit"` in the client). Webhook deliveries connect to the checked IP itself (no DNS rebinding window,
  TLS still validated against the host name). Range visitor totals count a person once (short one-way visitor keys in each daily rollup).
- **Phase 6 closing round**: T-57 share links (`POST /products/{slug}/share`, `GET /share/{code}`, storefront page `/s/{code}`, a Share button on the
  product page that falls back to showing the link), checkout pre-fills name, e-mail, phone and the default address from the account (with a picker
  when there are several), the platform admin now also covers jobs (retry), domains, reference-data overrides and "Open as owner" (15-minute
  impersonation with a banner and an Exit button). The coupon box in the cart panel is no longer a nested form (it caused a hydration warning).
- **Phase 6 gaps left**: none known. Operational notes: the browser needs the exact store origin in `ALLOWED_ORIGINS` for the cookie routes;
  `FRONTEND_BASE_URL` decides the host in e-mailed and shared links; visitor keys are capped at 50,000 per day (tested with a small cap: the day's own
  count stays exact and a range total is a floor plus the surplus).
