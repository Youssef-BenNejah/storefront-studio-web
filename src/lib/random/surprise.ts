import type { DesignConfig, SectionId } from "@/types/store";
import { mulberry32, pick } from "@/lib/random/seeded";
import { palettes } from "@/lib/design/palettes";
import { fontPairs } from "@/lib/design/fonts";
import { applyStylePreset } from "@/lib/data/defaults";
import { computeUniqueness } from "@/lib/uniqueness/compute";
import { fixContrast, luminance, passesAA, readableContrast } from "@/lib/design/contrast";

export type SurpriseScope = "palette" | "typography" | "style" | "components" | "layout" | "all";

const serifHeadings = new Set([
  "Playfair Display",
  "DM Serif Display",
  "Cormorant Garamond",
  "Fraunces",
  "Lora",
]);

/** Cohesion rules from the brief: keeps randomised results tasteful and readable. */
export function enforceCohesion(input: DesignConfig): DesignConfig {
  const d = structuredClone(input);
  const p = d.palette;
  const dark = luminance(p.background) < 0.18;
  if (dark && d.surface.texture === "paper") d.surface.texture = "flat";
  if (d.stylePreset === "brutalist") {
    if (d.shape.border === "none" || d.shape.border === "hairline") d.shape.border = "regular";
    d.shape.radius = Math.min(d.shape.radius, 4);
    if (!["offset", "none"].includes(d.shape.shadow)) d.shape.shadow = "offset";
  }
  if (d.stylePreset === "luxury") {
    if (!serifHeadings.has(d.typography.headingFont))
      d.typography.headingFont = "Cormorant Garamond";
    d.typography.headingCase = d.typography.headingCase === "smallcaps" ? "smallcaps" : "uppercase";
    d.typography.headingTracking = Math.min(0.08, Math.max(0.02, d.typography.headingTracking));
    d.shape.radius = Math.min(d.shape.radius, 4);
    if (d.shape.border !== "none") d.shape.border = "hairline";
    if (d.layout.density === "compact") d.layout.density = "spacious";
  }
  if (d.stylePreset === "playful") {
    d.shape.radius = Math.max(d.shape.radius, 16);
    d.components.button.shape = "pill";
    d.motion = "expressive";
  }
  const pair = fontPairs.find(
    (f) => f.heading === d.typography.headingFont && f.body === d.typography.bodyFont,
  );
  if (pair?.display && fontPairs.find((f) => f.heading === d.typography.bodyFont)?.display)
    d.typography.bodyFont = "Inter";
  if (!passesAA(p.text, p.background)) p.text = fixContrast(p.text, p.background);
  if (!passesAA(p.primaryContrast, p.primary)) p.primaryContrast = readableContrast(p.primary);
  if (!passesAA(p.textMuted, p.background)) p.textMuted = fixContrast(p.textMuted, p.background);
  return d;
}

const presets = [
  "minimal",
  "luxury",
  "streetwear",
  "organic",
  "playful",
  "brutalist",
  "futuristic",
  "vintage",
] as const;
const shuffle = <T>(random: () => number, list: T[]) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
};

function candidate(
  current: DesignConfig,
  seed: number,
  scope: SurpriseScope,
  arabic: boolean,
): DesignConfig {
  const r = mulberry32(seed);
  let d = structuredClone(current);
  d.seed = seed;
  const all = scope === "all";
  if (all || scope === "style") {
    d = applyStylePreset(d, pick(r, presets));
    d.shape.radius = pick(r, [d.shape.radius, 0, 4, 8, 12, 16, 24] as const);
    d.layout.container = pick(r, ["narrow", "standard", "wide", "full"] as const);
    d.surface.imageShape = pick(r, [
      "square",
      "4:5",
      "3:4",
      "16:9",
      "arch",
      "blob",
      "circle",
    ] as const);
    d.surface.imageHover = pick(r, ["none", "zoom", "swap", "tilt", "border"] as const);
    d.layout.dividers = pick(r, ["none", "line", "wave", "slant", "zigzag", "curve"] as const);
    d.surface.icons = pick(r, ["line", "solid", "duotone"] as const);
    d.surface.texture = pick(r, ["flat", "grain", "paper", "mesh", "dots"] as const);
    d.shape.shadow = pick(r, ["none", "soft", "offset", "long", "glow", "neumorphic"] as const);
    d.shape.border = pick(r, ["none", "hairline", "regular", "thick", "double"] as const);
    d.layout.density = pick(r, ["compact", "comfortable", "spacious", "airy"] as const);
    d.motion = pick(r, ["none", "subtle", "expressive"] as const);
  }
  if (all || scope === "palette") d.palette = { ...pick(r, palettes).tokens };
  if ((all || scope === "typography") && !arabic) {
    const pair = pick(
      r,
      fontPairs.filter((f) => !f.arabic),
    );
    d.typography = {
      ...d.typography,
      headingFont: pair.heading,
      bodyFont: pair.body,
      headingWeight: pick(r, [500, 600, 700, 800] as const),
      headingTracking: pick(r, [-0.03, -0.01, 0, 0.02, 0.06] as const),
      headingCase: pick(r, ["normal", "normal", "uppercase", "smallcaps"] as const),
      scale: pick(r, ["compact", "balanced", "airy"] as const),
    };
  }
  if (all || scope === "components") {
    d.components.button = {
      shape: pick(r, ["rect", "rounded", "pill", "cut"] as const),
      fill: pick(r, ["solid", "outline", "ghost", "gradient", "underline", "offset3d"] as const),
      size: pick(r, ["S", "M", "L"] as const),
      hover: pick(r, ["lift", "slide", "glow", "invert", "none"] as const),
      case: pick(r, ["normal", "upper"] as const),
    };
    d.components.productCard = {
      ...d.components.productCard,
      variant: pick(r, [1, 2, 3, 4, 5, 6, 7, 8] as const),
      pricePosition: pick(r, ["below", "below", "overlay", "beside"] as const),
      swatches: r() > 0.6,
    };
    d.components.input = pick(r, ["underline", "outlined", "filled", "floating"] as const);
    d.components.badge = pick(r, ["rounded", "square", "ribbon", "outlined"] as const);
    d.components.cart = pick(r, ["drawer", "modal", "page"] as const);
  }
  if (all || scope === "layout") {
    d.components.nav = pick(r, [
      "header-1",
      "header-2",
      "header-3",
      "header-4",
      "header-5",
    ] as const);
    d.layout.grid = pick(r, ["uniform", "masonry", "featured", "carousel"] as const);
    const max: Record<SectionId, number> = {
      announcement: 3,
      header: 1,
      hero: 6,
      categories: 4,
      products: 4,
      promo: 3,
      story: 3,
      testimonials: 3,
      features: 3,
      instagram: 1,
      newsletter: 1,
      faq: 1,
      footer: 4,
    };
    d.sections = d.sections.map((s) => ({ ...s, variant: 1 + Math.floor(r() * max[s.id]) }));
    const movable = d.sections.filter(
      (s) => !["announcement", "header", "hero", "footer"].includes(s.id),
    );
    const fixed = (id: SectionId) => d.sections.find((s) => s.id === id)!;
    d.sections = [
      fixed("announcement"),
      fixed("header"),
      fixed("hero"),
      ...shuffle(r, movable),
      fixed("footer"),
    ];
  }
  return enforceCohesion(d);
}

/** Tries up to 20 seeded candidates and returns the most unique one that stays cohesive. */
export function surprise(
  current: DesignConfig,
  seed: number,
  scope: SurpriseScope,
  others: DesignConfig[] = [],
  arabic = false,
): DesignConfig {
  let best = candidate(current, seed, scope, arabic);
  let bestScore = computeUniqueness(best, others);
  for (let attempt = 1; attempt < 20; attempt += 1) {
    const next = candidate(current, seed + attempt * 7919, scope, arabic);
    const score = computeUniqueness(next, others);
    if (score > bestScore) {
      best = next;
      bestScore = score;
    }
  }
  best.seed = seed;
  return best;
}
