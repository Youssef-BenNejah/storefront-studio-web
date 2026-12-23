/**
 * Exports the frontend constants as JSON classpath resources for the backend (docs/phases/phase-1).
 * Run from the frontend repo:  bun scripts/export-reference-data.ts
 * Output: ../backend/src/main/resources/reference/*.json
 */
import { mkdirSync, writeFileSync, copyFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { catalogSeeds } from "../src/lib/data/catalogs";
import { countries, currencies, registrars } from "../src/lib/data/countries";
import { applyStylePreset, createDefaultDesign } from "../src/lib/data/defaults";
import { palettes } from "../src/lib/design/palettes";
import { fontPairs } from "../src/lib/design/fonts";

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, "../../backend/src/main/resources/reference");
mkdirSync(out, { recursive: true });
const write = (name: string, value: unknown) =>
  writeFileSync(resolve(out, name), `${JSON.stringify(value, null, 1)}\n`, "utf8");

// C-01 business types (+ the seeds used by C-12)
const icons: Record<string, string> = {
  fashion: "shirt",
  "perfume-beauty": "sparkles",
  electronics: "cpu",
  "food-grocery": "apple",
  "home-decor": "sofa",
  jewelry: "gem",
  sports: "dumbbell",
  "books-stationery": "book-open",
  "kids-toys": "blocks",
  general: "shopping-bag",
};
write("catalog-seeds.json", catalogSeeds);
write(
  "business-types.json",
  Object.entries(catalogSeeds).map(([id, seed]) => ({
    id,
    label: seed.label,
    icon: icons[id] ?? "shopping-bag",
    defaultCategories: seed.categories,
    sampleHero: seed.hero,
  })),
);

// C-02 palettes, C-03 font pairs
write("palettes.json", palettes);
write(
  "font-pairs.json",
  fontPairs.map((pair) => ({
    ...pair,
    arabic: Boolean(pair.arabic),
    display: Boolean(pair.display),
    scripts: pair.arabic ? ["Arabic", "Latin"] : ["Latin"],
    weights: [400, 500, 600, 700, 800, 900],
    fontsource: {
      heading: pair.heading.toLowerCase().replace(/ /g, "-"),
      body: pair.body.toLowerCase().replace(/ /g, "-"),
    },
  })),
);

// C-04 style presets: what each preset applies on top of a neutral design
const base = createDefaultDesign("general", "en");
const presetIds = [
  "minimal",
  "luxury",
  "streetwear",
  "organic",
  "playful",
  "brutalist",
  "futuristic",
  "vintage",
] as const;
write(
  "style-presets.json",
  presetIds.map((id) => {
    const d = applyStylePreset(base, id);
    return {
      id,
      defaults: {
        shape: d.shape,
        layout: d.layout,
        surface: d.surface,
        motion: d.motion,
        typography: {
          headingFont: d.typography.headingFont,
          bodyFont: d.typography.bodyFont,
          headingWeight: d.typography.headingWeight,
          headingTracking: d.typography.headingTracking,
          headingCase: d.typography.headingCase,
        },
        button: d.components.button,
        productCardVariant: d.components.productCard.variant,
      },
    };
  }),
);

// C-05 design options, C-06 sections
const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
write("design-options.json", {
  headers: range(5).map((n) => `header-${n}`),
  heroes: range(6),
  productCardVariants: range(8),
  grids: ["uniform", "masonry", "featured", "carousel"],
  categoryStyles: range(4),
  button: {
    shape: ["rect", "rounded", "pill", "cut"],
    fill: ["solid", "outline", "ghost", "gradient", "underline", "offset3d"],
    size: ["S", "M", "L"],
    hover: ["lift", "slide", "glow", "invert", "none"],
    case: ["normal", "upper"],
  },
  footers: range(4),
  cartStyles: ["drawer", "modal", "page"],
  textures: ["flat", "grain", "paper", "mesh", "dots"],
  imageShapes: ["square", "4:5", "3:4", "16:9", "circle", "arch", "blob"],
  imageHovers: ["none", "zoom", "swap", "tilt", "border"],
  dividers: ["none", "line", "wave", "slant", "zigzag", "curve"],
  shadows: ["none", "soft", "offset", "long", "glow", "neumorphic"],
  borders: ["none", "hairline", "regular", "thick", "double"],
  icons: ["line", "solid", "duotone"],
  promoVariants: range(3),
  storyVariants: range(3),
  testimonialsVariants: range(3),
  uspsVariants: range(3),
  inputs: ["underline", "outlined", "filled", "floating"],
  badges: ["rounded", "square", "ribbon", "outlined"],
  motion: ["none", "subtle", "expressive"],
  density: ["compact", "comfortable", "spacious", "airy"],
  container: ["narrow", "standard", "wide", "full"],
  darkMode: ["light", "dark", "both"],
  headingWeights: [400, 500, 600, 700, 800, 900],
  headingCase: ["normal", "uppercase", "smallcaps"],
  scale: ["compact", "balanced", "airy"],
  baseSizes: [14, 15, 16, 17],
  pricePositions: ["below", "overlay", "beside"],
  radius: { min: 0, max: 40 },
  lineHeight: { min: 1.2, max: 1.9 },
});
write("sections.json", [
  { id: "announcement", variants: 3 },
  { id: "header", variants: 1 },
  { id: "hero", variants: 6 },
  { id: "categories", variants: 4 },
  { id: "products", variants: 4 },
  { id: "promo", variants: 3 },
  { id: "story", variants: 3 },
  { id: "testimonials", variants: 3 },
  { id: "features", variants: 3 },
  { id: "instagram", variants: 1 },
  { id: "newsletter", variants: 1 },
  { id: "faq", variants: 1 },
  { id: "footer", variants: 4 },
]);

// C-07 currencies, C-08 countries, C-09 registrars
const currencyMeta: Record<string, { symbol: string; decimals: number; locale: string; taxHint: number }> = {
  TND: { symbol: "DT", decimals: 3, locale: "fr-TN", taxHint: 19 },
  EUR: { symbol: "€", decimals: 2, locale: "fr-FR", taxHint: 20 },
  USD: { symbol: "$", decimals: 2, locale: "en-US", taxHint: 0 },
  MAD: { symbol: "MAD", decimals: 2, locale: "fr-MA", taxHint: 20 },
  DZD: { symbol: "DA", decimals: 2, locale: "fr-DZ", taxHint: 19 },
  AED: { symbol: "AED", decimals: 2, locale: "en-AE", taxHint: 5 },
  SAR: { symbol: "SAR", decimals: 2, locale: "ar-SA", taxHint: 15 },
};
write(
  "currencies.json",
  currencies.map((code) => ({ code, ...currencyMeta[code] })),
);
const iso: Record<string, [string, string, string]> = {
  Tunisia: ["TN", "ar", "+216"],
  France: ["FR", "fr", "+33"],
  Morocco: ["MA", "fr", "+212"],
  Algeria: ["DZ", "fr", "+213"],
  "United Arab Emirates": ["AE", "en", "+971"],
  "Saudi Arabia": ["SA", "ar", "+966"],
  "United States": ["US", "en", "+1"],
  Germany: ["DE", "en", "+49"],
  Italy: ["IT", "en", "+39"],
  Spain: ["ES", "en", "+34"],
  Belgium: ["BE", "fr", "+32"],
  Canada: ["CA", "en", "+1"],
  "United Kingdom": ["GB", "en", "+44"],
  Egypt: ["EG", "ar", "+20"],
  Qatar: ["QA", "ar", "+974"],
  Kuwait: ["KW", "ar", "+965"],
  Lebanon: ["LB", "ar", "+961"],
  Senegal: ["SN", "fr", "+221"],
};
write(
  "countries.json",
  countries.map((c) => ({
    name: c.name,
    flag: c.flag,
    code: iso[c.name]?.[0],
    defaultCurrency: c.currency,
    defaultLanguage: iso[c.name]?.[1],
    phonePrefix: iso[c.name]?.[2],
  })),
);
const dnsHelp: Record<string, string> = {
  GoDaddy: "https://www.godaddy.com/help/manage-dns-records-680",
  Namecheap: "https://www.namecheap.com/support/knowledgebase/article.aspx/319/2237/how-can-i-set-up-an-a-address-record-for-my-domain/",
  OVH: "https://help.ovhcloud.com/csm/en-dns-edit-dns-zone",
  Cloudflare: "https://developers.cloudflare.com/dns/manage-dns-records/how-to/create-dns-records/",
  Hostinger: "https://support.hostinger.com/en/articles/1583227-how-to-manage-dns-records",
  "Google Domains": "https://support.google.com/domains/answer/3290350",
};
write(
  "registrars.json",
  registrars.map((r) => ({ id: r.id, name: r.id, autoConnect: r.auto, dnsHelpUrl: dnsHelp[r.id] ?? null })),
);

// C-10 payment methods, C-11 static pages, C-14 blocked domains
write("payment-methods.json", [
  { id: "Card", label: "Card", online: true, enabled: false },
  { id: "Cash on delivery", label: "Cash on delivery", online: false, enabled: true },
  { id: "PayPal", label: "PayPal", online: true, enabled: false },
  { id: "Bank transfer", label: "Bank transfer", online: false, enabled: false },
  { id: "Apple Pay", label: "Apple Pay", online: true, enabled: false },
  { id: "D17", label: "D17", online: true, enabled: false },
]);
write("static-pages.json", ["about", "contact", "shipping", "returns", "privacy", "terms", "faq"].map((id) => ({
  id,
  templates: {
    en: `Default ${id} page. Replace this text with your own content.`,
    fr: `Page ${id} par défaut. Remplacez ce texte par votre propre contenu.`,
    ar: `صفحة ${id} الافتراضية. استبدل هذا النص بمحتواك الخاص.`,
  },
})));
write("blocked-domains.json", [
  "myshopify.com",
  "wixsite.com",
  "square.site",
  "webflow.io",
  "wordpress.com",
  "lovable.app",
  "vercel.app",
  "netlify.app",
]);

copyFileSync(resolve(here, "../src/lib/data/realCatalog.json"), resolve(out, "real-catalog.json"));
console.log("reference data written to", out);
