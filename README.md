# Storefront Studio

A front-end-only platform that generates a complete, unique e-commerce website (with its own admin dashboard) from an 11-step wizard. There is no backend: everything runs in the browser and persists to `localStorage`.

## Run it

```bash
bun install          # or npm install
bun run dev          # http://localhost:8080 (the next free port if taken)
bun run test         # Vitest (contrast, uniqueness, seeded RNG, cart/coupons, domain, migration, export)
bun run build        # builds the standalone storefront first, then the app
```

`bun run build:standalone` builds only the standalone storefront into `public/standalone/`. The "Download website (.zip)" export reads it (see *Export* below). Rebuild it after changing storefront or admin code.

## Demo login

On first visit the app seeds 8 sample stores (one per business type). Every one of their admin dashboards uses the same public demo login, which the sign-in page shows with a one-click fill button:

- Email: `admin@demo.store`
- Password: `Demo-Admin-2026`

Stores you create in the wizard get their own generated credentials (shown once on the success screen). **Reset demo** restores the 8 samples.

## Real product photos

Catalogs use real products and real photos, not generated art: product shots from the DummyJSON catalog (`cdn.dummyjson.com`), real book covers from Open Library, and Wikimedia Commons photographs for toys and stationery. They are baked into `src/lib/data/realCatalog.json` by `node scripts/build-real-catalog.mjs` (re-run it to refresh). Images load from those CDNs at runtime; if one fails, the storefront falls back to generated art for that image.

## Deploy (Netlify)

```bash
NITRO_PRESET=netlify bun run build   # standalone export first, then the app (outputs to dist/)
netlify deploy --prod --dir=dist
```

## Try it

1. `/` landing page with an animated demo and a gallery of seeded stores.
2. `/create` the wizard. Press **Surprise me** on any design step, tweak, then **Create my store**.
3. `/create/provisioning/:id` 12 simulated steps (tick "Simulate a DNS delay" to see the waiting state).
4. `/create/done/:id` the live storefront and admin side by side, link, QR code, credentials (shown once), ZIP download.
5. Place an order in the storefront, then open **Orders** in the admin. It is there.
6. `/stores` live thumbnails, compare mode, duplicate design, delete. **Reset demo** (landing and footer) wipes all local data.

## Stack, and one deviation from the brief

The brief asked for Vite + React Router (HashRouter). This repository was already scaffolded on **TanStack Start + TanStack Router (file routes)** with Vite, React 19, Tailwind 4, Zustand, zod, recharts, framer-motion and JSZip, so I kept it rather than rewriting the foundation. Routes are file-based under `src/routes`. The generated storefront itself uses its own hash/path router, so the standalone export works on any static host.

## Architecture

```
src/
  types/store.ts            Every shape (Store, DesignConfig, Product, Order, ...)
  store/useStudioStore.ts   Zustand + persist (key storefront-studio-state, versioned + migrated)
  lib/
    design/                 tokens (design -> CSS variables), palettes, font pairs, contrast (WCAG), derive (palette from a colour/logo)
    random/                 seeded RNG (mulberry32), surprise() with cohesion rules
    uniqueness/             uniqueness score + the variant math (combinations.ts)
    data/                   business-type catalogs (EN/FR/AR), defaults, countries/registrars
    art/                    generated SVG product art, hero art, logos (monogram/wordmark)
    commerce/cart.ts        totals, shipping, tax, coupons
    domain/validators.ts    domain validation + the DNS records to add
    auth/password.ts        salted SHA-256 hashing via Web Crypto
    export/zip.ts           builds the downloadable site
  storefront/               the generated site: headers, heroes, cards, sections, pages, cart, checkout
  admin/                    login, overview, orders, products, categories, customers, discounts, appearance, domain, settings, Ctrl+K
  platform/                 landing, wizard, provisioning, success, my stores, browser frame
  standalone/main.tsx       entry for the exported static site
standalone/index.html + vite.standalone.config.ts   separate build -> public/standalone
```

Design is data. A store's look is one `DesignConfig` object turned into CSS custom properties (`--store-*`) and `data-*` attributes on a single `.sf` element, so nothing is hard-coded per store. The storefront lays out with container queries, which is why the device toggle works inside the browser frame.

## 50,000+ combinations

`src/lib/uniqueness/combinations.ts` multiplies the independent choices (also shown on the landing page and asserted in tests):

| Choice | Options |
| --- | --- |
| Palettes | 14 |
| Font pairings | 16 |
| Style presets | 8 |
| Headers | 5 |
| Heroes | 6 |
| Product card styles | 8 |
| Grid layouts | 4 |
| Category styles | 4 |
| Button shape x fill | 4 x 6 |
| Footers | 4 |
| Cart styles | 3 |
| Textures | 5 |
| Promo / story / testimonials / USPs | 3 x 3 x 3 x 3 |

14 x 16 x 8 x 5 x 6 x 8 x 4 x 4 x 24 x 4 x 3 x 5 x 81 is roughly 8 x 10^11, far past 50,000. Radius, density, spacing, tracking, section order and custom colours are not even counted. The wizard also shows a **uniqueness score** against your other stores and warns under 60.

## Extending

- **New palette**: add an entry in `src/lib/design/palettes.ts` (the contrast checker and Surprise-me pick it up).
- **New font pair**: add to `src/lib/design/fonts.ts`, `bun add @fontsource-variable/<font>`, and import it in `src/styles.css` and `src/standalone/fonts.css`.
- **New business type**: add to the `BusinessType` union, `catalogSeeds` in `src/lib/data/catalogs.ts` (EN/FR/AR names, products, hero copy), and an icon in `steps.tsx`.
- **New storefront variant** (hero, card, footer...): add the component in `src/storefront`, register it in the variant switch, bump the count in `combinations.ts`, and add CSS to `storefront.css`.
- **Real backend later**: all reads and writes go through `useStudioStore` and `lib/repositories/studio-repository.ts`. Swap those for API calls. The provisioning steps in `platform/pipeline.ts` are already async functions.

## Export

**Download website (.zip)** produces a static site: `index.html`, `assets/`, `store.config.json`, `CNAME`, `_redirects`, `vercel.json`, `robots.txt`, `sitemap.xml`, `DNS-SETUP.md`, `README.md`, and optionally `ADMIN-CREDENTIALS.txt`. The plain password is **never** written into `store.config.json`. Serve the folder over HTTP (`npx serve .`); the admin is at `/#/admin`.

## What is simulated

Nothing leaves your browser. Simulated: payments (every card and wallet), domain purchase (a demo payment sheet, no card is charged), DNS checks and propagation, HTTPS issuance, email sending, two-factor, analytics and visitor counts, stock notifications, and order tracking. Passwords are salted and hashed with Web Crypto before storage, and the one-time plain password is cleared when you click "I saved it".

## Notes and decisions

- Where the brief was silent I chose the most polished option: admin dark mode, version history on publish, bulk order actions, CSV exports.
- Arabic uses RTL layout and Arabic-capable fonts (Cairo, Tajawal).
- Everything is keyboard reachable, forms have labels and error messages, and `prefers-reduced-motion` disables confetti and the landing loop.
