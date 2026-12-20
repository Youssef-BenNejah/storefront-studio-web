# Phase B3: images, status and findings

Measured 2026-12-20, same machine and method as `PERF-BASELINE.md`. Raw: `docs/perf/b3-lighthouse-code-only.json`. **B3 is not finished:** WebP output is blocked on a dependency that needs your approval (see "Blocked").

## Audit of what existed

- Uploads were re-encoded to JPEG (opaque) or PNG (alpha) at three widths, 320, 800 and 1600, plus the original. EXIF is dropped, SVG is sanitised. Files already had `Cache-Control: public, max-age=31536000, immutable`.
- The original (`orig.*`) was served publicly. The product payload carried one URL per image, no sizes, no dimensions.
- The storefront used plain `<img>` tags: no `srcset`, no `sizes`, no `decoding`, and everything outside the cards loaded eagerly. 42 `<img>` in the app.
- The demo and test catalogues point at a third-party CDN (`cdn.dummyjson.com`), not at uploaded files, so none of the above applied to them.

## Done

Backend
1. **Five widths** per image: 320, 640, 960, 1280, 1920. A step is only made when it is smaller than the photo, plus the photo's own size when it is below 1920, so nothing is upscaled (a 1200 px photo gets 320, 640, 960, 1200). `sm`, `md` and `lg` keep their names for 320, 960 and 1920.
2. **Dimensions, a tiny blurred placeholder (about 1 KB data URL) and the average colour** are stored per asset and returned on the media API (`sizes`, `placeholder`, `dominant`).
3. **The original is no longer public.** `orig.*` returns 404; it stays in storage for re-processing.
4. **The public product API now sends, per image,** `width`, `height`, a ready `srcset`, `placeholder` and `dominant` (for uploaded photos). Assets are read in one query per response, not one per image, and the response is cached like the rest (B2).
5. **Opaque images with an unused alpha channel** now become JPEG instead of PNG.
6. **Backfill:** `POST /api/v1/stores/{id}/media/backfill?importRemote=false&limit=100` (owner only). It rebuilds sizes, placeholder and colour for older assets from the stored original, and with `importRemote=true` downloads product photos that are only a remote URL into the store's library through the normal upload checks (SSRF guard, upload rate limit of 30 per 10 minutes) and points the product at them. Call again until `remaining` is 0.

Frontend
7. **One shared `<Img>`** (`src/storefront/Img.tsx`) with `srcset`/`sizes`, intrinsic width and height, `decoding="async"`, the placeholder as background, lazy loading by default, and `loading="eager"` plus `fetchpriority="high"` for the LCP image. Used for product cards (including the hover image), the product page (main image, gallery, thumbnails), the search results and quick view, and all hero and editorial slots (`HeroImg`: the first hero image is high priority, the rest lazy). Four more below-the-fold `<img>` in sections are now lazy.
8. Generated art and remote photos keep working unchanged (plain `src`).

Tests: `mvn verify` green (148 unit, 108 integration), new assertions for the five widths, placeholder, colour and the hidden original; `tsc`, ESLint (0 errors), vitest (112 passed) and Playwright checkout, wizard and the mobile pages (17 of 17) pass.

## Measured

| Lighthouse mobile, slow 4G, perf-100 (median of 3) | Baseline | After B3 code |
|---|---|---|
| Home: score / LCP / total transfer / requests | 47 / 10.2 s / 714 KB / 75 | 46 / 9.3 s / 475 KB / 71 |
| Product: score / LCP / total transfer / requests | 47 / 10.1 s / 790 KB / 80 | 49 / 9.1 s / 617 KB / 80 |

Transfer fell by a third on the home page (images below the fold are no longer loaded). **LCP barely moved, and the reason is not images.** The Lighthouse timeline of the home page shows the first API call starting at 6.2 s (the 262 KB of JavaScript has to download and run first), then config and categories, then product pages 1 and 2 one after the other, and the first product card at about 8 to 9 s. The image is the last link of a long chain. Fixing LCP needs B4 (per-page data, no full catalogue), B5 (smaller JavaScript) and B6 (HTML rendered on the server so the hero image is in the first response and can be preloaded). B3 is a prerequisite for that, not the cure.

## Blocked: WebP, and why it matters

The JDK cannot write WebP, and the library already in the project (TwelveMonkeys) only reads it. For a photo with real transparency the only lossless choice is PNG. Importing the demo catalogue's own images as a test showed what that costs:

| Image | On the CDN (WebP) | Re-encoded here (PNG) |
|---|---|---|
| product photo 1000 px | 16 KB | 623 KB (960 px step: 626 KB) |
| thumbnail 300 px | 4 KB | 55 KB |

That is 15 to 40 times heavier, so **I did not run `importRemote` on real data and it stays off by default.** Opaque photos are fine (JPEG), but cut-out product shots with transparent backgrounds are common in shops. WebP (lossy, with alpha) fixes it and is about 25 to 35% smaller than JPEG for opaque photos too.

I need a WebP encoder. The usual choice is `org.sejda.imageio:webp-imageio` from Maven Central, about 2 MB with its native libraries for Windows, Linux and macOS. Adding a dependency downloads it, so I am asking first (AVIF has no mature Java encoder; skip it).

## Not done

- WebP (above), and therefore the Lighthouse image audits ("serve images in next-gen formats", "properly size images") on uploaded photos.
- A preload of the LCP image: a single-page app cannot preload before its JavaScript runs. Needs B6.
- Running the backfill on the 91 remaining demo images (see above).
